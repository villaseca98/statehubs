// Virtual tour of one property: the floor plan, its rooms with a photo or a
// 360° panorama each, the doors between rooms, and what visitors did inside.
// Pure and shared: the CRM editor, the public tour page, the owner portal and
// the `crm-tour` edge function all read the same shapes from here.
//
// The tour lives in the property record as `data.statehubs_tour`. Images are
// the private property assets (`statehubs_media` paths); the public page only
// ever receives short-lived signed URLs minted by the edge function.

export type TourRoomKind = 'pano' | 'photo';
export interface TourRect { x: number; y: number; w: number; h: number } // 0–1, relative to the plan
export interface TourDoor { to: string; yaw: number; pitch: number }       // degrees inside the panorama
export interface TourRoom {
  id: string;
  name: string;
  kind: TourRoomKind;
  image?: string;          // storage path of the room's photo or panorama
  rect: TourRect;
  doors: TourDoor[];
  note?: string;           // one line the agent wants buyers to know ("south-facing, morning sun")
}
export interface PropertyTour {
  v: 1;
  plan?: string;           // storage path of the floor plan image
  rooms: TourRoom[];
  start?: string;          // room the tour opens in
  published: boolean;
  token?: string;          // public buyer link /v/<token>
  ownerToken?: string;     // private owner report /p/<ownerToken>
  agentName?: string;      // name the assistant introduces itself with
  welcome?: string;
}

export const TOUR_KEY = 'statehubs_tour';
export const MAX_ROOMS = 24;
export const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;
const ASSET_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i;
/** Built-in sample images (`sample:salon`) used by the demo and the empty-state preview; never signed by the server. */
export const SAMPLE_RE = /^sample:[a-z0-9_-]{1,30}$/;
const imageOk = (v: unknown): v is string => typeof v === 'string' && (ASSET_RE.test(v) || SAMPLE_RE.test(v));
const ID_RE = /^[a-z0-9_-]{1,40}$/i;

const clamp01 = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
/** Replaces control characters (code < 32) with `sub`, keeping newlines and tabs when asked. */
export const stripControl = (v: string, sub = '', keepLines = false) => [...v].map((c) => { const n = c.charCodeAt(0); return n < 32 && !(keepLines && (n === 9 || n === 10)) ? sub : c; }).join('');
const text = (v: unknown, max: number) => (typeof v === 'string' ? stripControl(v, ' ').trim().slice(0, max) : '');
const angle = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);

export const emptyTour = (): PropertyTour => ({ v: 1, rooms: [], published: false });

/** Reads whatever is stored and returns a safe tour; unknown or broken parts are dropped, never thrown. */
export function parseTour(value: unknown): PropertyTour {
  if (!value || typeof value !== 'object') return emptyTour();
  const raw = value as Record<string, unknown>;
  const rooms: TourRoom[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(raw.rooms) ? raw.rooms : []) {
    if (!r || typeof r !== 'object' || rooms.length >= MAX_ROOMS) continue;
    const o = r as Record<string, unknown>;
    const id = typeof o.id === 'string' && ID_RE.test(o.id) ? o.id : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const rect = (o.rect && typeof o.rect === 'object' ? o.rect : {}) as Record<string, unknown>;
    const x = clamp01(rect.x), y = clamp01(rect.y);
    rooms.push({
      id,
      name: text(o.name, 60) || 'Room',
      kind: o.kind === 'photo' ? 'photo' : 'pano',
      ...(imageOk(o.image) ? { image: o.image } : {}),
      rect: { x, y, w: Math.max(0.02, Math.min(1 - x, clamp01(rect.w))), h: Math.max(0.02, Math.min(1 - y, clamp01(rect.h))) },
      doors: (Array.isArray(o.doors) ? o.doors : []).slice(0, 12).flatMap((d) => {
        if (!d || typeof d !== 'object') return [];
        const dd = d as Record<string, unknown>;
        return typeof dd.to === 'string' && ID_RE.test(dd.to) ? [{ to: dd.to, yaw: angle(dd.yaw, -180, 180), pitch: angle(dd.pitch, -80, 80) }] : [];
      }),
      ...(text(o.note, 160) ? { note: text(o.note, 160) } : {}),
    });
  }
  // Doors may only lead to rooms that still exist.
  for (const room of rooms) room.doors = room.doors.filter((d) => d.to !== room.id && seen.has(d.to));
  const tour: PropertyTour = { v: 1, rooms, published: raw.published === true };
  if (imageOk(raw.plan)) tour.plan = raw.plan;
  if (typeof raw.start === 'string' && seen.has(raw.start)) tour.start = raw.start;
  if (typeof raw.token === 'string' && TOKEN_RE.test(raw.token)) tour.token = raw.token;
  if (typeof raw.ownerToken === 'string' && TOKEN_RE.test(raw.ownerToken)) tour.ownerToken = raw.ownerToken;
  if (text(raw.agentName, 30)) tour.agentName = text(raw.agentName, 30);
  if (text(raw.welcome, 280)) tour.welcome = text(raw.welcome, 280);
  return tour;
}

/** Every storage path the tour uses, for signing on the server. */
export const tourAssets = (t: PropertyTour) => [...new Set([t.plan, ...t.rooms.map((r) => r.image)].filter((p): p is string => !!p))];

/** An image path belongs to this app and record: the edge function never signs anything else. */
export const ownsAsset = (path: string, appId: string, recordId: string) => ASSET_RE.test(path) && path.startsWith(`${appId}/${recordId}/`);

export const startRoom = (t: PropertyTour) => t.rooms.find((r) => r.id === t.start) ?? t.rooms.find((r) => r.image) ?? t.rooms[0];

/** A tour can go public once at least one room has an image. */
export const tourReady = (t: PropertyTour) => t.rooms.some((r) => !!r.image);

/** Rooms whose rectangles touch on the plan. Used to suggest doors the agent then places. */
export function neighbours(t: PropertyTour, id: string, gap = 0.015): string[] {
  const a = t.rooms.find((r) => r.id === id);
  if (!a) return [];
  return t.rooms.filter((b) => b.id !== id && (() => {
    const ax2 = a.rect.x + a.rect.w, ay2 = a.rect.y + a.rect.h, bx2 = b.rect.x + b.rect.w, by2 = b.rect.y + b.rect.h;
    const overlapX = Math.min(ax2, bx2) - Math.max(a.rect.x, b.rect.x);
    const overlapY = Math.min(ay2, by2) - Math.max(a.rect.y, b.rect.y);
    const touchX = Math.abs(ax2 - b.rect.x) <= gap || Math.abs(bx2 - a.rect.x) <= gap;
    const touchY = Math.abs(ay2 - b.rect.y) <= gap || Math.abs(by2 - a.rect.y) <= gap;
    return (touchX && overlapY > gap) || (touchY && overlapX > gap) || (overlapX > gap && overlapY > gap);
  })()).map((b) => b.id);
}

/** Rooms reachable from a room: placed doors first, then plan neighbours without a door yet. */
export function exits(t: PropertyTour, id: string): { to: string; placed: boolean; yaw?: number; pitch?: number }[] {
  const room = t.rooms.find((r) => r.id === id);
  if (!room) return [];
  const placed = room.doors.map((d) => ({ ...d, placed: true }));
  const rest = neighbours(t, id).filter((n) => !room.doors.some((d) => d.to === n)).map((to) => ({ to, placed: false }));
  return [...placed, ...rest];
}

/** A random URL-safe token (Web Crypto in both the browser and Deno). */
export function newToken(bytes = 18): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  let s = '';
  for (const b of a) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Publishing keeps existing links stable; unpublishing keeps them too, so re-publishing does not break shared links. */
export function publish(t: PropertyTour, on: boolean): PropertyTour {
  return { ...t, published: on, token: t.token ?? newToken(), ownerToken: t.ownerToken ?? newToken() };
}

// ── Public facts ────────────────────────────────────────────────────────────
// Only these property fields ever leave the CRM on the public page. Contact
// details, owner, notes, commissions and internal fields never do.
export const PUBLIC_FIELDS = ['titulo', 'nombre', 'tipo', 'operacion', 'precio', 'moneda', 'currency', 'metros', 'habitaciones', 'banos', 'zona', 'ciudad', 'barrio', 'planta', 'ascensor', 'terraza', 'garaje', 'orientacion', 'anio', 'estado_conservacion', 'gastos_comunidad', 'ibi', 'certificado_energetico', 'certificado', 'calefaccion', 'aire', 'descripcion', 'description', 'capacidad', 'referencia'] as const;
export type PublicFacts = Partial<Record<(typeof PUBLIC_FIELDS)[number], string | number | boolean>>;
export function publicFacts(data: Record<string, unknown>): PublicFacts {
  const out: PublicFacts = {};
  for (const k of PUBLIC_FIELDS) {
    const v = data[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, k === 'descripcion' || k === 'description' ? 1500 : 120);
  }
  return out;
}

/** The public name of a listing: its title, or «Piso en Ruzafa». Never the street address. */
export function publicTitle(data: Record<string, unknown>): string {
  const t = typeof data.titulo === 'string' && data.titulo.trim() ? data.titulo : typeof data.nombre === 'string' ? data.nombre : '';
  if (t.trim()) return t.trim().slice(0, 120);
  const kind = typeof data.tipo === 'string' && data.tipo ? data.tipo[0].toUpperCase() + data.tipo.slice(1) : 'Vivienda';
  return typeof data.zona === 'string' && data.zona.trim() ? `${kind} en ${data.zona.trim()}`.slice(0, 120) : kind;
}

/** Monthly mortgage payment, for the assistant and the buyer card. */
export function monthlyPayment(price: number, downPct = 0.2, years = 30, rate = 0.03): number {
  const p = price * (1 - downPct), r = rate / 12, n = years * 12;
  if (!(p > 0)) return 0;
  return r === 0 ? p / n : (p * r) / (1 - (1 + r) ** -n);
}

// ── Visits and the owner report ─────────────────────────────────────────────
export type TourEventKind = 'view' | 'room' | 'time' | 'question' | 'qualified' | 'booking';
export interface TourEvent { kind: TourEventKind; session: string; room?: string | null; text?: string | null; seconds?: number | null; created_at: string }
export interface OwnerReport {
  from: string; to: string;
  visitors: number; avgSeconds: number; questions: number; qualified: number; bookings: number;
  rooms: { id: string; name: string; share: number }[];
  topQuestions: { topic: QuestionTopic; count: number }[];
  previousVisitors: number;
}

const normQ = (q: string) => q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Topic buckets so "¿cuánto es la comunidad?" and "gastos de comunidad" count as one question. */
const TOPICS: [RegExp, QuestionTopic][] = [
  [/precio|negoci|rebaj|oferta|price|offer|discount/, 'price'],
  [/comunidad|gastos|ibi|fees|tax|hoa/, 'costs'],
  [/hipoteca|cuota|financ|mortgage|loan/, 'mortgage'],
  [/garaje|parking|aparca|garage/, 'parking'],
  [/sol|luz|orienta|light|sun/, 'light'],
  [/visit|ver|quedar|viewing|visit/, 'viewing'],
  [/zona|barrio|colegio|metro|tren|school|area|neighbo/, 'area'],
  [/reform|estado|antig|renov|condition/, 'condition'],
];
export type QuestionTopic = 'price' | 'costs' | 'mortgage' | 'parking' | 'light' | 'viewing' | 'area' | 'condition' | 'other';
export function questionTopic(q: string): QuestionTopic {
  const n = normQ(q);
  return TOPICS.find(([re]) => re.test(n))?.[1] ?? 'other';
}

/** The owner's weekly report from raw events. `rooms` gives names; time spent per room weights the attention. */
export function ownerReport(events: TourEvent[], rooms: Pick<TourRoom, 'id' | 'name'>[], now: Date, days = 7): OwnerReport {
  const to = now.getTime(), from = to - days * 864e5, prevFrom = from - days * 864e5;
  const inRange = (e: TourEvent, a: number, b: number) => { const t = Date.parse(e.created_at); return t >= a && t < b; };
  const cur = events.filter((e) => inRange(e, from, to + 1));
  const sessions = new Set(cur.filter((e) => e.kind === 'view').map((e) => e.session));
  const prev = new Set(events.filter((e) => e.kind === 'view' && inRange(e, prevFrom, from)).map((e) => e.session));
  const perSession = new Map<string, number>();
  const perRoom = new Map<string, number>();
  for (const e of cur) {
    if (e.kind !== 'time' || !e.seconds || e.seconds <= 0) continue;
    const s = Math.min(e.seconds, 600);
    perSession.set(e.session, (perSession.get(e.session) ?? 0) + s);
    if (e.room) perRoom.set(e.room, (perRoom.get(e.room) ?? 0) + s);
  }
  for (const e of cur) if (e.kind === 'room' && e.room && !perRoom.has(e.room)) perRoom.set(e.room, 1);
  const totalRoom = [...perRoom.values()].reduce((a, b) => a + b, 0);
  const qs = new Map<QuestionTopic, number>();
  for (const e of cur) if (e.kind === 'question' && e.text) { const k = questionTopic(e.text); qs.set(k, (qs.get(k) ?? 0) + 1); }
  const avg = perSession.size ? [...perSession.values()].reduce((a, b) => a + b, 0) / perSession.size : 0;
  return {
    from: new Date(from).toISOString(), to: new Date(to).toISOString(),
    visitors: sessions.size,
    avgSeconds: Math.round(avg),
    questions: cur.filter((e) => e.kind === 'question').length,
    qualified: new Set(cur.filter((e) => e.kind === 'qualified').map((e) => e.session)).size,
    bookings: cur.filter((e) => e.kind === 'booking').length,
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, share: totalRoom ? (perRoom.get(r.id) ?? 0) / totalRoom : 0 })).sort((a, b) => b.share - a.share),
    topQuestions: [...qs].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    previousVisitors: prev.size,
  };
}
