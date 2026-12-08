// Public side of the property virtual tour. No login: a buyer opens
// /v/<token>, an owner opens /p/<ownerToken>. Deploy with --no-verify-jwt.
//
// POST { action: "load",  token }                          → property facts, rooms, signed image URLs, free viewing slots
// POST { action: "event", token, session, kind, room?, seconds? }  → records a view, a room change or time spent
// POST { action: "chat",  token, session, messages, room?, language? } → assistant reply; may save the lead and book a viewing
// POST { action: "owner", token: ownerToken }               → the owner's weekly report
//
// [SECURITY] Tokens are random 18-byte strings stored in the property record
// (data.statehubs_tour). Only published tours answer. Only whitelisted public
// fields and images under the same app/record prefix ever leave the server;
// signed URLs live one hour. Every write is scoped to the tour's app id.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { ownerReport, ownsAsset, parseTour, publicFacts, TOKEN_RE, TOUR_KEY, tourAssets } from "../_shared/blueprint/tour.ts";
import type { PropertyTour, TourEvent } from "../_shared/blueprint/tour.ts";
import { cleanHistory, cleanLead, leadRecords, systemPrompt, TOUR_TOOLS, transcript } from "../_shared/blueprint/tourAgent.ts";
import type { LeadPatch } from "../_shared/blueprint/tourAgent.ts";
import { buildSlots } from "../_shared/blueprint/slots.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MODEL = "claude-sonnet-5-5";
const BUCKET = "crm-property-media";
const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
// [SECURITY] Bound what one visitor can trigger.
const EVENTS_PER_HOUR = 400;
const CHATS_PER_HOUR = 30;
const CHATS_PER_TOUR_DAY = 600;
const TOOL_ROUNDS = 3;
const AVAILABILITY = { days: [1, 2, 3, 4, 5, 6], from: "10:00", to: "20:00", slotMinutes: 60, breakFrom: "14:00", breakTo: "16:00" };

const madridNow = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
const db = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
type DB = ReturnType<typeof db>;
interface Found { id: string; app_id: string; data: Record<string, unknown>; tour: PropertyTour }

async function findTour(client: DB, token: string, field: "token" | "ownerToken"): Promise<Found | null> {
  if (!TOKEN_RE.test(token)) return null;
  const { data } = await client.from("crm_records").select("id, app_id, data")
    .in("entity", ["inmueble", "alojamiento"]).eq(`data->${TOUR_KEY}->>${field}`, token).limit(2);
  // [SECURITY] Exactly one match, and the parsed tour must carry the same token.
  if (!data || data.length !== 1) return null;
  const row = data[0] as { id: string; app_id: string; data: Record<string, unknown> };
  const tour = parseTour(row.data[TOUR_KEY]);
  if (!tour.published || tour[field] !== token) return null;
  return { ...row, tour };
}

async function slotsFor(client: DB, f: Found): Promise<string[]> {
  const { data } = await client.from("crm_records").select("data").eq("app_id", f.app_id).eq("entity", "cita_inmo");
  const taken = (data ?? []).map((r) => String((r.data as Record<string, unknown>).cuando ?? "")).filter(Boolean);
  return buildSlots(AVAILABILITY, taken, madridNow(), 5).flatMap((d) => d.slots.filter((s) => !s.taken).map((s) => s.value.replace("T", " "))).slice(0, 18);
}

async function countSince(client: DB, f: Found, filter: { session?: string; kind?: string }, ms: number) {
  let q = client.from("crm_tour_events").select("id", { count: "exact", head: true }).eq("record_id", f.id).gte("created_at", new Date(Date.now() - ms).toISOString());
  if (filter.session) q = q.eq("session", filter.session);
  if (filter.kind) q = q.eq("kind", filter.kind);
  const { count } = await q;
  return count ?? 0;
}

const logEvent = (client: DB, f: Found, e: { kind: string; session: string; room?: string | null; text?: string | null; seconds?: number | null }) =>
  client.from("crm_tour_events").insert({ app_id: f.app_id, record_id: f.id, ...e });

async function agencyName(client: DB, f: Found) {
  const { data } = await client.from("crm_apps").select("name").eq("id", f.app_id).maybeSingle();
  return String(data?.name ?? "");
}

async function load(client: DB, f: Found) {
  const paths = tourAssets(f.tour).filter((p) => ownsAsset(p, f.app_id, f.id));
  const images: Record<string, string> = {};
  if (paths.length) {
    const { data } = await client.storage.from(BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) images[s.path] = s.signedUrl;
  }
  const agency = await agencyName(client, f);
  const facts = publicFacts(f.data);
  return {
    title: String(f.data.titulo ?? f.data.nombre ?? ""), agency, facts,
    tour: { rooms: f.tour.rooms, plan: f.tour.plan, start: f.tour.start, agentName: f.tour.agentName ?? "Lucía", welcome: f.tour.welcome ?? "" },
    images, slots: await slotsFor(client, f), ai: !!Deno.env.get("ANTHROPIC_API_KEY"),
  };
}

// One lead per visitor session: the conversation record carries the session id.
async function upsertLead(client: DB, f: Found, session: string, patch: LeadPatch, text: string) {
  const { data: rows } = await client.from("crm_records").select("id, data").eq("app_id", f.app_id).eq("entity", "conversacion").eq("data->>tour_session", session).limit(1);
  const prev = rows?.[0] as { id: string; data: Record<string, unknown> } | undefined;
  const known: LeadPatch = { ...((prev?.data._tour_lead as LeadPatch) ?? {}), ...patch };
  const title = String(f.data.titulo ?? f.data.nombre ?? "inmueble");
  const { contact, conversation, qualified } = leadRecords(known, { propertyId: f.id, title, now: madridNow().toISOString().slice(0, 16), transcript: text });
  let contactId = typeof prev?.data.contacto === "string" ? prev.data.contacto : "";
  if (contactId) {
    const { data: cur } = await client.from("crm_records").select("data").eq("id", contactId).eq("app_id", f.app_id).maybeSingle();
    if (cur) await client.from("crm_records").update({ data: { ...(cur.data as Record<string, unknown>), ...contact }, updated_at: new Date().toISOString() }).eq("id", contactId).eq("app_id", f.app_id);
  } else if (known.name || known.phone || known.email) {
    const { data: made } = await client.from("crm_records").insert({ app_id: f.app_id, entity: "contacto_inmo", data: { ...contact, alta: madridNow().toISOString().slice(0, 10) } }).select("id").single();
    contactId = made?.id ? String(made.id) : "";
  }
  const convData = { ...(prev?.data ?? { inicio: madridNow().toISOString().slice(0, 16) }), ...conversation, tour_session: session, _tour_lead: known, ...(contactId ? { contacto: contactId } : {}) };
  if (prev) await client.from("crm_records").update({ data: convData, updated_at: new Date().toISOString() }).eq("id", prev.id).eq("app_id", f.app_id);
  else await client.from("crm_records").insert({ app_id: f.app_id, entity: "conversacion", data: convData });
  return { known, qualified, contactId };
}

async function bookViewing(client: DB, f: Found, session: string, slot: string, lead: LeadPatch, text: string): Promise<Record<string, unknown>> {
  if (!lead.name || !lead.phone) return { ok: false, error: "need_name_and_phone" };
  if (await countSince(client, f, { session, kind: "booking" }, 86400e3) >= 2) return { ok: false, error: "already_booked" };
  const r = await upsertLead(client, f, session, lead, text);
  const title = String(f.data.titulo ?? f.data.nombre ?? "inmueble");
  const when = slot.replace(" ", "T");
  await client.from("crm_records").insert({ app_id: f.app_id, entity: "cita_inmo", data: {
    titulo: `Visita · ${title} · ${lead.name}`, tipo: "visita", cuando: when, inmueble: f.id, resultado: "pendiente",
    ...(r.contactId ? { contacto: r.contactId } : {}), notas: "Reservada desde el tour virtual. Confirmar con el comprador.",
  } });
  const { data: conv } = await client.from("crm_records").select("id, data").eq("app_id", f.app_id).eq("entity", "conversacion").eq("data->>tour_session", session).limit(1);
  if (conv?.[0]) await client.from("crm_records").update({ data: { ...(conv[0].data as Record<string, unknown>), estado: "agendado", cita: when } }).eq("id", conv[0].id).eq("app_id", f.app_id);
  await logEvent(client, f, { kind: "booking", session, text: slot });
  return { ok: true, slot };
}

async function chat(client: DB, f: Found, session: string, body: Record<string, unknown>) {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "ai_unavailable" }, 503);
  const history = cleanHistory(body.messages);
  if (!history.length) return json({ error: "empty" }, 400);
  if (await countSince(client, f, { session, kind: "question" }, 3600e3) >= CHATS_PER_HOUR) return json({ error: "rate_limited" }, 429);
  if (await countSince(client, f, { kind: "question" }, 86400e3) >= CHATS_PER_TOUR_DAY) return json({ error: "rate_limited" }, 429);
  const question = history.at(-1)!.content;
  const room = typeof body.room === "string" ? body.room.slice(0, 40) : undefined;
  await logEvent(client, f, { kind: "question", session, room, text: question.slice(0, 300) });

  const slots = await slotsFor(client, f);
  const { data: prevRows } = await client.from("crm_records").select("data").eq("app_id", f.app_id).eq("entity", "conversacion").eq("data->>tour_session", session).limit(1);
  const known = (prevRows?.[0]?.data as Record<string, unknown> | undefined)?._tour_lead as Record<string, string> ?? {};
  const system = systemPrompt({
    facts: publicFacts(f.data), title: String(f.data.titulo ?? f.data.nombre ?? ""), agency: await agencyName(client, f),
    agentName: f.tour.agentName ?? "Lucía", language: body.language === "en" ? "en" : "es",
    rooms: f.tour.rooms.map(({ id, name, note }) => ({ id, name, note })), currentRoom: room, slots, known,
  });

  const messages: { role: string; content: unknown }[] = history.map((m) => ({ role: m.role, content: m.content }));
  let reply = "", booked: string | null = null, qualified = false;
  for (let round = 0; round <= TOOL_ROUNDS; round++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: AbortSignal.timeout(45_000),
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, system, messages, tools: TOUR_TOOLS }),
    });
    if (!res.ok) { console.error("anthropic", res.status, (await res.text()).slice(0, 300)); return json({ error: "ai_failed" }, 502); }
    const data = await res.json() as { content: { type: string; text?: string; id?: string; name?: string; input?: unknown }[]; stop_reason: string };
    reply = data.content.filter((c) => c.type === "text").map((c) => c.text).join("").trim() || reply;
    const uses = data.content.filter((c) => c.type === "tool_use");
    if (data.stop_reason !== "tool_use" || !uses.length) break;
    const results = [];
    for (const u of uses) {
      let out: Record<string, unknown> = { ok: false };
      const text = transcript(history, reply || "…", madridNow().toTimeString().slice(0, 5));
      if (u.name === "save_lead") {
        const r = await upsertLead(client, f, session, cleanLead(u.input), text);
        if (r.qualified && !qualified) { qualified = true; await logEvent(client, f, { kind: "qualified", session }); }
        out = { ok: true };
      } else if (u.name === "book_viewing") {
        const i = (u.input ?? {}) as Record<string, unknown>;
        const slot = String(i.slot ?? "");
        if (booked) out = { ok: false, error: "already_booked", slot: booked };
        else if (!slots.includes(slot)) out = { ok: false, error: "slot_not_free", free: slots.slice(0, 6) };
        else {
          const r = await bookViewing(client, f, session, slot, cleanLead({ name: i.name, phone: i.phone }), text);
          if (r.ok) booked = slot;
          out = r;
        }
      }
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out) });
    }
    messages.push({ role: "assistant", content: data.content }, { role: "user", content: results });
  }
  // Keep the transcript current even when no tool ran this turn.
  const { data: conv } = await client.from("crm_records").select("id, data").eq("app_id", f.app_id).eq("entity", "conversacion").eq("data->>tour_session", session).limit(1);
  if (conv?.[0]) await client.from("crm_records").update({ data: { ...(conv[0].data as Record<string, unknown>), transcripcion: transcript(history, reply, madridNow().toTimeString().slice(0, 5)), ultima_actividad: madridNow().toISOString().slice(0, 16) } }).eq("id", conv[0].id).eq("app_id", f.app_id);
  return json({ reply: reply || "…", booked, qualified });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const client = db();
  const action = String(body.action ?? "");
  const token = String(body.token ?? "");

  if (action === "owner") {
    const f = await findTour(client, token, "ownerToken");
    if (!f) return json({ error: "not_found" }, 404);
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const { data } = await client.from("crm_tour_events").select("kind, session, room, text, seconds, created_at").eq("record_id", f.id).gte("created_at", since).limit(20000);
    const report = ownerReport((data ?? []) as TourEvent[], f.tour.rooms, new Date());
    const { data: visits } = await client.from("crm_records").select("data").eq("app_id", f.app_id).eq("entity", "cita_inmo").eq("data->>inmueble", f.id);
    const viewings = (visits ?? []).map((v) => String((v.data as Record<string, unknown>).cuando ?? "")).filter(Boolean).sort();
    return json({ title: String(f.data.titulo ?? f.data.nombre ?? ""), facts: publicFacts(f.data), report, viewings: viewings.slice(-20) });
  }

  const f = await findTour(client, token, "token");
  if (!f) return json({ error: "not_found" }, 404);
  if (action === "load") return json(await load(client, f));

  const session = String(body.session ?? "");
  if (!SESSION_RE.test(session)) return json({ error: "bad_session" }, 400);
  if (action === "event") {
    const kind = String(body.kind ?? "");
    if (!["view", "room", "time"].includes(kind)) return json({ error: "bad_kind" }, 400);
    if (await countSince(client, f, { session }, 3600e3) >= EVENTS_PER_HOUR) return json({ ok: false }, 429);
    const room = typeof body.room === "string" && f.tour.rooms.some((r) => r.id === body.room) ? body.room : null;
    const seconds = kind === "time" && typeof body.seconds === "number" ? Math.max(0, Math.min(600, Math.round(body.seconds))) : null;
    await logEvent(client, f, { kind, session, room, seconds });
    return json({ ok: true });
  }
  if (action === "chat") return chat(client, f, session, body);
  if (action === "book") {
    // Booking from the form, without the assistant.
    const slot = String(body.slot ?? "");
    if (!(await slotsFor(client, f)).includes(slot)) return json({ ok: false, error: "slot_not_free" }, 409);
    const lead = cleanLead({ name: body.name, phone: body.phone, email: body.email });
    const { data: prev } = await client.from("crm_records").select("data").eq("app_id", f.app_id).eq("entity", "conversacion").eq("data->>tour_session", session).limit(1);
    const before = String((prev?.[0]?.data as Record<string, unknown> | undefined)?.transcripcion ?? "");
    const line = `[${madridNow().toTimeString().slice(0, 5)}] Comprador: (reserva desde el formulario del tour) ${slot}`;
    const r = await bookViewing(client, f, session, slot, lead, (before ? `${before}\n${line}` : line).slice(-12000));
    return json(r, r.ok ? 200 : 400);
  }
  return json({ error: "unknown_action" }, 400);
});
