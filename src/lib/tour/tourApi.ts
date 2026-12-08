// Client for the public tour (`crm-tour` edge function). The token "demo"
// never reaches the server: it serves a sample flat painted in the browser,
// with a scripted assistant, so the demo and the landing work without login.
import { supabase } from '@/lib/supabase';
import { monthlyPayment, ownerReport, questionTopic } from '@shared/blueprint/tour';
import type { OwnerReport, PublicFacts, TourEvent, TourRoom } from '@shared/blueprint/tour';
import type { TourChatMessage } from '@shared/blueprint/tourAgent';
import { doorAngle, SAMPLE_ROOMS } from './samplePanorama';

export interface LoadedTour {
  title: string; agency: string; facts: PublicFacts;
  tour: { rooms: TourRoom[]; plan?: string; start?: string; agentName: string; welcome: string };
  images: Record<string, string>; slots: string[]; ai: boolean; demo?: boolean;
}
export interface OwnerView { title: string; facts: PublicFacts; report: OwnerReport; viewings: string[]; demo?: boolean }
export interface ChatResult { reply: string; booked?: string | null; qualified?: boolean }

export const DEMO_TOKEN = 'demo';
export class TourError extends Error { constructor(public code: string) { super(code); } }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new TourError('no_server');
  const { data, error } = await supabase.functions.invoke('crm-tour', { body });
  if (error) {
    let code = 'failed';
    try { code = String((await (error as { context?: Response }).context?.json())?.error ?? code); } catch { /* not JSON */ }
    throw new TourError(code);
  }
  return data as T;
}

// ── Demo flat ────────────────────────────────────────────────────────────────
const door = (room: keyof typeof SAMPLE_ROOMS, i: number, to: string) => {
  const d = SAMPLE_ROOMS[room].doors[i];
  return { to, ...doorAngle(SAMPLE_ROOMS[room], d.wall, d.at) };
};
export const DEMO_ROOMS: TourRoom[] = [
  { id: 'salon', name: 'Salón', kind: 'pano', image: 'sample:salon', rect: { x: 0.05, y: 0.22, w: 0.6, h: 0.42 }, doors: [door('salon', 0, 'cocina'), door('salon', 1, 'dormitorio'), door('salon', 2, 'bano'), { to: 'terraza', ...doorAngle(SAMPLE_ROOMS.salon, 'N', 0, 1.2) }], note: 'Orientación sur, sol toda la mañana. 28 m².' },
  { id: 'cocina', name: 'Cocina', kind: 'pano', image: 'sample:cocina', rect: { x: 0.65, y: 0.22, w: 0.3, h: 0.3 }, doors: [door('cocina', 0, 'salon')], note: 'Reformada en 2023, electrodomésticos incluidos.' },
  { id: 'dormitorio', name: 'Dormitorio principal', kind: 'pano', image: 'sample:dormitorio', rect: { x: 0.36, y: 0.64, w: 0.4, h: 0.32 }, doors: [door('dormitorio', 0, 'salon')], note: 'Armario empotrado de 2,4 m.' },
  { id: 'bano', name: 'Baño', kind: 'pano', image: 'sample:bano', rect: { x: 0.05, y: 0.64, w: 0.31, h: 0.26 }, doors: [door('bano', 0, 'salon')] },
  { id: 'terraza', name: 'Terraza', kind: 'pano', image: 'sample:terraza', rect: { x: 0.05, y: 0.04, w: 0.6, h: 0.18 }, doors: [door('terraza', 0, 'salon')], note: '14 m² con vistas despejadas.' },
];
export const DEMO_FACTS: PublicFacts = { titulo: 'Ático con terraza en Ruzafa', tipo: 'Ático', operacion: 'Venta', precio: 389000, moneda: 'EUR', metros: 92, habitaciones: 2, banos: 1, ciudad: 'Valencia', barrio: 'Ruzafa', planta: '6ª', ascensor: true, terraza: true, gastos_comunidad: 65, ibi: 420, certificado_energetico: 'C', orientacion: 'Sur' };

function demoSlots(now = new Date()): string[] {
  const out: string[] = [];
  for (let d = 1; out.length < 9 && d < 10; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    if (day.getDay() === 0) continue;
    const ymd = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    for (const h of ['10:00', '12:00', '17:00']) out.push(`${ymd} ${h}`);
  }
  return out;
}

export function demoTour(): LoadedTour {
  return { title: String(DEMO_FACTS.titulo), agency: 'Inmobiliaria Demo', facts: DEMO_FACTS, tour: { rooms: DEMO_ROOMS, start: 'salon', agentName: 'Lucía', welcome: '' }, images: {}, slots: demoSlots(), ai: true, demo: true };
}

const euro = (n: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(n);
/** A scripted assistant for the demo, grounded in the same public facts. */
export function demoReply(history: TourChatMessage[], room?: string): ChatResult {
  const last = history.at(-1)?.content ?? '';
  const n = last.toLowerCase();
  const p = Number(DEMO_FACTS.precio);
  const phone = /(\+?\d[\d\s]{7,})/.exec(last)?.[1];
  if (phone) return { reply: `¡Perfecto! Te he reservado la visita del ${demoSlots()[0].replace(' ', ' a las ')}. Te llegará la confirmación y el agente te llamará para cualquier cosa. ¿Algo más que quieras saber del piso?`, booked: demoSlots()[0], qualified: true };
  if (/\d{5,}|\d+\s?k|mil/.test(n)) return { reply: 'Gracias, con ese presupuesto encaja muy bien. ¿Tienes ya la hipoteca preaprobada o comprarías al contado? Y si te apetece verlo en persona, dime tu nombre y teléfono y te busco hueco esta semana.', qualified: true };
  switch (questionTopic(last)) {
    case 'price': return { reply: `Está a ${euro(p)} €. Las ofertas las valora el propietario, así que si quieres hacer una te pongo en contacto con el agente. ¿Qué presupuesto manejas?` };
    case 'costs': return { reply: `La comunidad son ${DEMO_FACTS.gastos_comunidad} € al mes y el IBI unos ${DEMO_FACTS.ibi} € al año. Certificado energético ${DEMO_FACTS.certificado_energetico}.` };
    case 'mortgage': return { reply: `Como referencia, con un 20 % de entrada a 30 años al 3 % saldría por unos ${euro(Math.round(monthlyPayment(p)))} € al mes. Es una estimación, el banco decide. ¿Ya tienes la hipoteca preaprobada?` };
    case 'parking': return { reply: 'Este piso no incluye plaza de garaje. Se lo pregunto al agente por si hay alguna en alquiler en el edificio, ¿te parece?' };
    case 'light': return { reply: 'Es un sexto con orientación sur y el salón tiene un ventanal a la terraza, así que entra sol toda la mañana.' };
    case 'viewing': return { reply: `Claro. Tengo hueco el ${demoSlots()[0].replace(' ', ' a las ')} o el ${demoSlots()[1].replace(' ', ' a las ')}. Dime tu nombre y teléfono y te la reservo.` };
    case 'area': return { reply: 'Está en pleno Ruzafa: mercado, colegios y el metro de Colón a diez minutos andando.' };
    case 'condition': return { reply: 'La cocina se reformó en 2023 y el resto está en buen estado. El agente te puede pasar el detalle de la reforma.' };
    default: return { reply: room === 'terraza' ? 'La terraza tiene 14 m² y vistas despejadas. ¿Qué te gustaría saber?' : 'Buena pregunta. Te lo confirmo con el agente y te contesta hoy mismo. Mientras, ¿qué presupuesto manejas y para cuándo te gustaría mudarte?' };
  }
}

export function demoOwner(now = new Date()): OwnerView {
  const ev: TourEvent[] = [];
  const at = (daysAgo: number, h: number) => new Date(now.getTime() - daysAgo * 864e5 - h * 36e5).toISOString();
  const rooms = ['salon', 'terraza', 'cocina', 'dormitorio', 'bano'];
  const weights = [0.34, 0.24, 0.2, 0.15, 0.07];
  for (let i = 0; i < 61; i++) {
    const s = `demo${i}`, d = (i * 7) % 7, h = (i * 5) % 12;
    ev.push({ kind: 'view', session: s, created_at: at(d, h) });
    rooms.forEach((r, k) => ev.push({ kind: 'time', session: s, room: r, seconds: Math.round(160 * weights[k] * (1 + (i % 4) / 3)), created_at: at(d, h) }));
  }
  for (let i = 0; i < 44; i++) ev.push({ kind: 'view', session: `old${i}`, created_at: at(8 + (i % 6), 1) });
  ['¿Cuánto es la comunidad?', '¿Aceptan ofertas?', '¿Tiene garaje?', '¿Cuánto pagaría de hipoteca?', '¿Cuánto es la comunidad al mes?', '¿Se puede negociar el precio?', '¿Da el sol por la tarde?', '¿Puedo ir a verlo el sábado?', 'Gastos de IBI?', '¿Tiene garaje cerca?', '¿Precio final?']
    .forEach((q, i) => ev.push({ kind: 'question', session: `demo${i}`, text: q, created_at: at(i % 6, 2) }));
  for (let i = 0; i < 9; i++) ev.push({ kind: 'qualified', session: `demo${i}`, created_at: at(i % 6, 2) });
  for (let i = 0; i < 4; i++) ev.push({ kind: 'booking', session: `demo${i}`, created_at: at(i, 2) });
  const slots = demoSlots(now);
  return { title: String(DEMO_FACTS.titulo), facts: DEMO_FACTS, report: ownerReport(ev, DEMO_ROOMS, now), viewings: [slots[0], slots[2], slots[4], slots[7]], demo: true };
}

// ── API ──────────────────────────────────────────────────────────────────────
export const loadTour = (token: string) => token === DEMO_TOKEN ? Promise.resolve(demoTour()) : call<LoadedTour>({ action: 'load', token });
export const ownerView = (token: string) => token === DEMO_TOKEN ? Promise.resolve(demoOwner()) : call<OwnerView>({ action: 'owner', token });
export function sendEvent(token: string, session: string, kind: 'view' | 'room' | 'time', room?: string, seconds?: number) {
  if (token === DEMO_TOKEN) return;
  call({ action: 'event', token, session, kind, room, seconds }).catch(() => { /* analytics never blocks the visit */ });
}
export async function chat(token: string, session: string, messages: TourChatMessage[], room?: string, language?: string): Promise<ChatResult> {
  if (token === DEMO_TOKEN) { await new Promise((r) => setTimeout(r, 700)); return demoReply(messages, room); }
  return call<ChatResult>({ action: 'chat', token, session, messages, room, language });
}
export async function book(token: string, session: string, slot: string, name: string, phone: string, email?: string): Promise<{ ok: boolean; error?: string }> {
  if (token === DEMO_TOKEN) return { ok: true };
  return call({ action: 'book', token, session, slot, name, phone, email });
}

/** One visitor id per tab, so a refresh keeps the same conversation. */
export function sessionId(): string {
  const key = 'statehubs.tour.session';
  try {
    const cur = sessionStorage.getItem(key);
    if (cur && /^[A-Za-z0-9_-]{8,64}$/.test(cur)) return cur;
    const made = crypto.randomUUID().replace(/-/g, '');
    sessionStorage.setItem(key, made);
    return made;
  } catch { return crypto.randomUUID().replace(/-/g, ''); }
}

/** URL to show for an image ref: a signed URL from the server, or a painted sample. */
export function imageUrl(ref: string | undefined, images: Record<string, string>, sample: (ref: string) => string): string {
  if (!ref) return '';
  return ref.startsWith('sample:') ? sample(ref) : images[ref] ?? '';
}
