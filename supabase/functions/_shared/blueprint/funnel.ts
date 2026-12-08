// How a listing is doing, from first look to offer, per source. Pure and
// without AI: the owner's «Mi venta», «Hoy» and Lucía's weekly report all
// read the same numbers.
//
// Where the numbers come from (never invented):
// - Views: the owner's own page (tour events, one per visit session) plus what
//   the owner writes down each week from each portal's stats (`portal_stats`).
// - Requests: buyer contacts (their `origen` is the source) plus contacts the
//   owner noted from a portal; phones: contacts with a phone, and call or
//   WhatsApp clicks on the own page; viewings: `cita_inmo` of the home;
//   offers: contacts with an `oferta` amount (or the «Oferta recibida» step).
import type { AppRecord } from './types';

export const SOURCES = ['idealista', 'fotocasa', 'habitaclia', 'milanuncios', 'web', 'redes', 'directo', 'desconocido'] as const;
export type Source = typeof SOURCES[number];
export const SOURCE_LABEL: Record<Source, string> = {
  idealista: 'Idealista', fotocasa: 'Fotocasa', habitaclia: 'Habitaclia', milanuncios: 'Milanuncios',
  web: 'Tu página', redes: 'Redes sociales', directo: 'Directo', desconocido: 'Sin saber',
};
/** Portals where the owner has to copy the views by hand (no public API). */
export const PORTALS: Source[] = ['idealista', 'fotocasa', 'habitaclia', 'milanuncios'];
export const STATS_KEY = 'portal_stats';

/** Any `origen`, `utm_source` or `?src=` value to a known source. */
export function normalizeSource(value: unknown): Source {
  const v = String(value ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  if (!v) return 'desconocido';
  if (v.includes('idealista')) return 'idealista';
  if (v.includes('fotocasa')) return 'fotocasa';
  if (v.includes('habitaclia')) return 'habitaclia';
  if (v.includes('milanuncio')) return 'milanuncios';
  if (/^(web|tour|web_chat|pagina|landing|statehubs)/.test(v)) return 'web';
  if (/instagram|facebook|meta|tiktok|whatsapp_status|redes|social|twitter|x\.com|linkedin/.test(v)) return 'redes';
  if (/directo|direct|cartel|recomendacion|llamada|boca|amigo|vecino/.test(v)) return 'directo';
  return 'desconocido';
}

export interface PortalStat { semana: string; fuente: Source; visitas: number; contactos: number }
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 1e7) : 0);

/** The manual weekly stats of a home, cleaned; one row per week and portal (the last one wins). */
export function portalStats(property: AppRecord): PortalStat[] {
  const raw = property.data[STATS_KEY];
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, PortalStat>();
  for (const r of raw.slice(-500)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.semana !== 'string' || !YMD.test(o.semana)) continue;
    const semana = weekStart(new Date(`${o.semana}T12:00:00`));
    const fuente = normalizeSource(o.fuente);
    out.set(`${semana}|${fuente}`, { semana, fuente, visitas: count(o.visitas), contactos: count(o.contactos) });
  }
  return [...out.values()].sort((a, b) => a.semana.localeCompare(b.semana) || a.fuente.localeCompare(b.fuente));
}

/** Saves (or replaces) the numbers of one portal for one week. Zeros remove the row. */
export function upsertPortalStat(property: AppRecord, stat: { semana: string; fuente: Source; visitas: number; contactos: number }): PortalStat[] {
  const semana = weekStart(new Date(`${stat.semana}T12:00:00`));
  const rest = portalStats(property).filter((s) => !(s.semana === semana && s.fuente === stat.fuente));
  const row = { semana, fuente: stat.fuente, visitas: count(stat.visitas), contactos: count(stat.contactos) };
  return (row.visitas || row.contactos ? [...rest, row] : rest).sort((a, b) => a.semana.localeCompare(b.semana) || a.fuente.localeCompare(b.fuente));
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Monday of the week of `d`, as YYYY-MM-DD (local time). */
export function weekStart(d: Date): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return ymd(x);
}

/** An event of the owner's own page, as `crm_tour_events` keeps it. */
export interface PageEvent { kind: string; session: string; source?: string | null; created_at: string }

export const FUNNEL = [
  { key: 'visitas', label: 'Visitas al anuncio' },
  { key: 'solicitudes', label: 'Piden información' },
  { key: 'telefonos', label: 'Dejan teléfono' },
  { key: 'citas', label: 'Visitas a la casa' },
  { key: 'ofertas', label: 'Ofertas' },
] as const;
export type FunnelKey = typeof FUNNEL[number]['key'];
export type Counts = Record<FunnelKey, number>;
export interface SourceRow extends Counts { source: Source }
export interface WeekRow { semana: string; visitas: number; solicitudes: number }
export interface Alert { level: 'warn' | 'info' | 'good'; text: string }
export interface ListingFunnel {
  totals: Counts; sources: SourceRow[]; weeks: WeekRow[]; alerts: Alert[];
  /** True when nothing at all has been measured yet. */
  empty: boolean;
}

const zero = (): Counts => ({ visitas: 0, solicitudes: 0, telefonos: 0, citas: 0, ofertas: 0 });
const dateOf = (r: AppRecord, ...keys: string[]) => {
  for (const k of keys) { const v = r.data[k]; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); }
  return r.created_at ? r.created_at.slice(0, 10) : null;
};

/**
 * The funnel of one home. `records` are the app's records: in particular mode
 * every buyer contact is about the one home; viewings must point to it.
 */
export function listingFunnel({ property, records, events = [], now, weeks = 6 }: {
  property: AppRecord; records: AppRecord[]; events?: PageEvent[]; now: Date; weeks?: number;
}): ListingFunnel {
  const by = new Map<Source, Counts>();
  const row = (s: Source) => { let c = by.get(s); if (!c) by.set(s, c = zero()); return c; };
  const thisWeek = weekStart(now);
  const weekKeys: string[] = [];
  for (let i = weeks - 1; i >= 0; i--) { const d = new Date(`${thisWeek}T12:00:00`); d.setDate(d.getDate() - 7 * i); weekKeys.push(ymd(d)); }
  const perWeek = new Map(weekKeys.map((k) => [k, { semana: k, visitas: 0, solicitudes: 0 }]));
  const bump = (day: string | null, key: 'visitas' | 'solicitudes', n = 1) => { if (!day) return; const w = perWeek.get(weekStart(new Date(`${day}T12:00:00`))); if (w) w[key] += n; };

  // Own page: one view per visit session, and the phone clicks.
  const seen = new Set<string>(), phoned = new Set<string>();
  for (const e of events) {
    const src = e.source ? normalizeSource(e.source) : 'web';
    if (e.kind === 'view' && !seen.has(e.session)) { seen.add(e.session); row(src).visitas++; bump(e.created_at.slice(0, 10), 'visitas'); }
    if ((e.kind === 'call' || e.kind === 'whatsapp') && !phoned.has(e.session)) { phoned.add(e.session); row(src).telefonos++; }
  }
  // What the owner copied from each portal.
  for (const s of portalStats(property)) {
    row(s.fuente).visitas += s.visitas; row(s.fuente).solicitudes += s.contactos;
    const w = perWeek.get(s.semana); if (w) { w.visitas += s.visitas; w.solicitudes += s.contactos; }
  }
  // Buyers.
  const contacts = records.filter((r) => r.entity === 'contacto_inmo' && r.data.crm_archived !== true && (r.data.tipo === undefined || r.data.tipo === 'comprador' || r.data.tipo === 'inquilino'));
  const sourceOf = new Map<string, Source>();
  let offers = 0;
  for (const c of contacts) {
    const src = normalizeSource(c.data.origen);
    sourceOf.set(c.id, src);
    const r = row(src);
    r.solicitudes++; bump(dateOf(c, 'alta'), 'solicitudes');
    if (typeof c.data.telefono === 'string' && c.data.telefono.trim()) r.telefonos++;
    if (typeof c.data.oferta === 'number' && c.data.oferta > 0) { r.ofertas++; offers++; }
  }
  for (const v of records) {
    if (v.entity !== 'cita_inmo' || v.data.inmueble !== property.id || v.data.estado === 'cancelada' || v.data.resultado === 'cancelada') continue;
    row(sourceOf.get(String(v.data.contacto)) ?? 'desconocido').citas++;
  }
  const steps = property.data.venta_pasos;
  if (!offers && steps && typeof steps === 'object' && typeof (steps as Record<string, unknown>).oferta_recibida === 'string') row('desconocido').ofertas++;

  const sources = SOURCES.filter((s) => by.has(s)).map((s) => ({ source: s, ...by.get(s)! }))
    .filter((r) => r.visitas || r.solicitudes || r.telefonos || r.citas || r.ofertas)
    .sort((a, b) => b.visitas - a.visitas || b.solicitudes - a.solicitudes);
  const totals = zero();
  for (const r of sources) for (const k of Object.keys(totals) as FunnelKey[]) totals[k] += r[k];
  const weekRows = weekKeys.map((k) => perWeek.get(k)!);
  const empty = sources.length === 0;
  return { totals, sources, weeks: weekRows, alerts: alertsFor(totals, sources, weekRows, empty, portalStats(property).length > 0), empty };
}

const pct = (a: number, b: number) => (b ? a / b : 0);

/** Plain-language warnings, the strongest first. Small numbers never trigger them. */
export function alertsFor(t: Counts, sources: SourceRow[], weeks: WeekRow[], empty: boolean, hasPortalStats: boolean): Alert[] {
  const out: Alert[] = [];
  if (empty) return [{ level: 'info', text: 'Aún no hay datos. Cada lunes, apunta las visitas que te enseña cada portal y aquí verás qué funciona.' }];
  if (t.visitas >= 150 && pct(t.solicitudes, t.visitas) < 0.01) out.push({ level: 'warn', text: 'Muchas visitas y pocos contactos: revisa el precio o la foto principal.' });
  if (t.solicitudes >= 5 && t.citas === 0) out.push({ level: 'warn', text: 'Te escriben pero nadie viene a verla: llama en menos de 24 h y ofrece dos horarios concretos.' });
  if (t.citas >= 6 && t.ofertas === 0) out.push({ level: 'warn', text: 'Muchas visitas a la casa y ninguna oferta: el precio puede estar por encima de lo que pagan en la zona.' });
  const [prev, cur] = weeks.slice(-2);
  if (prev && cur && prev.visitas >= 40 && cur.visitas < prev.visitas / 2) out.push({ level: 'warn', text: 'Esta semana las visitas han caído a menos de la mitad: renueva el anuncio o cambia la foto principal.' });
  for (const s of sources) if (s.visitas >= 80 && s.solicitudes === 0) out.push({ level: 'warn', text: `${SOURCE_LABEL[s.source]}: ${s.visitas} visitas y nadie ha preguntado. Revisa ahí las fotos y el título.` });
  const best = [...sources].filter((s) => s.solicitudes >= 3).sort((a, b) => b.solicitudes - a.solicitudes)[0];
  if (best && sources.length > 1) out.push({ level: 'good', text: `${SOURCE_LABEL[best.source]} es lo que más contactos te trae (${best.solicitudes}).` });
  if (!hasPortalStats) out.push({ level: 'info', text: 'Apunta las visitas de los portales para saber cuántos ven el anuncio y cuántos preguntan.' });
  return out.slice(0, 4);
}
