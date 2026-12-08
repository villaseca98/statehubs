// Particular mode: one owner selling one home without an agency. Pure and
// shared. The sale timeline (listing → viewings → offer → deposit contract →
// notary), the next step, and how much the owner keeps versus an agency.
//
// Progress is stored in the property record: `data.venta_pasos` maps a step
// key to the day it was ticked ("YYYY-MM-DD"). Steps with `auto` tick
// themselves from the data (price set, photos, a viewing done…), so the owner
// only ticks what software cannot know.
import type { AppRecord, Blueprint } from './types.ts';
import { composeApp } from './modules.ts';
import { parseTour } from './tour.ts';

export const STEPS_KEY = 'venta_pasos';
export const SELLER_MODULES = ['mi_venta', 'contactos_inmo', 'instagram', 'agenda_inmo'];
export const isSellerApp = (bp: Pick<Blueprint, 'views'>) => bp.views.some((v) => v.type === 'sale');
export const composeSeller = (name: string) => composeApp('crm', name, SELLER_MODULES);

export type StageKey = 'anuncio' | 'visitas' | 'oferta' | 'arras' | 'notaria';
export interface SaleStep { key: string; label: string; help: string; auto?: (c: SaleContext) => boolean; action?: 'tour' | 'leads' | 'viewings' | 'edit' }
export interface SaleStage { key: StageKey; label: string; goal: string; steps: SaleStep[] }
export interface SaleContext { property: AppRecord; records: AppRecord[]; now: Date }

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const linked = (c: SaleContext, entity: string, field = 'inmueble') => c.records.filter((r) => r.entity === entity && r.data[field] === c.property.id);
const photos = (p: AppRecord) => (Array.isArray(p.data.statehubs_media) ? p.data.statehubs_media.filter((a) => (a as { kind?: string })?.kind === 'image').length : 0) + (s(p.data.foto) ? 1 : 0);
const contacts = (c: SaleContext) => c.records.filter((r) => r.entity === 'contacto_inmo' && r.data.crm_archived !== true);
const viewings = (c: SaleContext) => linked(c, 'cita_inmo');
const past = (c: SaleContext, r: AppRecord) => s(r.data.cuando) !== '' && Date.parse(s(r.data.cuando)) < c.now.getTime();

export const SALE_STAGES: SaleStage[] = [
  { key: 'anuncio', label: 'Anuncio', goal: 'Deja tu casa lista para que la vean bien.', steps: [
    { key: 'datos', label: 'Pon el precio y los datos básicos', help: 'Precio, metros, habitaciones y baños. Es lo primero que filtra un comprador.', auto: (c) => n(c.property.data.precio) > 0 && n(c.property.data.metros) > 0 && n(c.property.data.habitaciones) > 0, action: 'edit' },
    { key: 'fotos', label: 'Sube al menos 8 fotos', help: 'Con luz de día, ventanas abiertas y la casa recogida. Las fotos deciden si te llaman.', auto: (c) => photos(c.property) >= 8, action: 'edit' },
    { key: 'certificado', label: 'Consigue el certificado energético', help: 'Es obligatorio para anunciar. Lo hace un técnico en unos días y suele costar entre 60 y 150 €.', auto: (c) => s(c.property.data.certificado) !== '' || s(c.property.data.certificado_energetico) !== '', action: 'edit' },
    { key: 'tour', label: 'Publica tu tour virtual', help: 'Los compradores recorren la casa y tu asistente les responde a cualquier hora.', auto: (c) => parseTour(c.property.data.statehubs_tour).published, action: 'tour' },
    { key: 'portales', label: 'Publica en los portales', help: 'Idealista, Fotocasa y Habitaclia. Usa el mismo texto y las mismas fotos en todos.' },
  ] },
  { key: 'visitas', label: 'Visitas', goal: 'Atiende a los interesados y enseña la casa.', steps: [
    { key: 'interesados', label: 'Recibe tus primeros interesados', help: 'Cada persona que pregunta queda guardada con su teléfono y lo que busca.', auto: (c) => contacts(c).length > 0, action: 'leads' },
    { key: 'agendar', label: 'Agenda la primera visita', help: 'Mejor en grupos de visitas el mismo día: se nota que hay interés.', auto: (c) => viewings(c).length > 0, action: 'viewings' },
    { key: 'visita_hecha', label: 'Haz la primera visita', help: 'Apunta después qué le gustó y qué no. Te ayudará a negociar.', auto: (c) => viewings(c).some((r) => past(c, r)), action: 'viewings' },
  ] },
  { key: 'oferta', label: 'Oferta', goal: 'Negocia con calma y por escrito.', steps: [
    { key: 'oferta_recibida', label: 'Recibe una oferta por escrito', help: 'Pide siempre la oferta por escrito, con importe y forma de pago (hipoteca o contado).' },
    { key: 'oferta_aceptada', label: 'Acepta una oferta', help: 'Antes de aceptar, confirma que el comprador tiene la hipoteca aprobada o el dinero.' },
  ] },
  { key: 'arras', label: 'Arras', goal: 'Reserva la venta con un contrato de arras.', steps: [
    { key: 'nota_simple', label: 'Pide la nota simple', help: 'En el Registro de la Propiedad o por internet, unos 10 €. Comprueba que no hay cargas que no conozcas.' },
    { key: 'contrato_arras', label: 'Prepara el contrato de arras', help: 'Normalmente el comprador entrega un 10 % del precio. Que lo revise un profesional antes de firmar.' },
    { key: 'arras_firmadas', label: 'Firma las arras', help: 'Guarda una copia firmada y el justificante de la transferencia.' },
  ] },
  { key: 'notaria', label: 'Notaría', goal: 'Firma la escritura y entrega las llaves.', steps: [
    { key: 'cita_notaria', label: 'Pide cita en la notaría', help: 'La elige normalmente el comprador. Pide que te envíen el borrador de la escritura antes.' },
    { key: 'papeles', label: 'Reúne los papeles', help: 'Último recibo del IBI, certificado de la comunidad sin deudas, certificado energético y cédula si te la piden.' },
    { key: 'firma', label: 'Firma y entrega las llaves', help: 'Después, da de baja o cambia de titular la luz, el agua y el gas, y presenta la plusvalía municipal.' },
  ] },
];

export const ALL_STEPS = SALE_STAGES.flatMap((st) => st.steps.map((step) => ({ ...step, stage: st.key })));

export function ticked(property: AppRecord): Record<string, string> {
  const v = property.data[STEPS_KEY];
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) if (ALL_STEPS.some((x) => x.key === k) && typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) out[k] = d;
  return out;
}

export interface StepState extends SaleStep { stage: StageKey; done: boolean; automatic: boolean; on?: string }
export interface StageState { key: StageKey; label: string; goal: string; steps: StepState[]; done: number; total: number; complete: boolean }
export interface SaleProgress { stages: StageState[]; current: StageState; next?: StepState; done: number; total: number; finished: boolean }

/** Where the sale is. The current stage is the first one with something left; later steps ticked early still count. */
export function saleProgress(c: SaleContext): SaleProgress {
  const marks = ticked(c.property);
  const stages = SALE_STAGES.map((st) => {
    const steps = st.steps.map((step) => {
      const automatic = !!step.auto?.(c);
      return { ...step, stage: st.key, automatic, done: automatic || !!marks[step.key], on: marks[step.key] };
    });
    const done = steps.filter((x) => x.done).length;
    return { key: st.key, label: st.label, goal: st.goal, steps, done, total: steps.length, complete: done === steps.length };
  });
  // Ticking a later stage by hand means the sale moved on, even if an earlier box was left empty.
  const furthest = stages.reduce((i, st, k) => (st.steps.some((x) => x.done && !x.automatic) ? k : i), 0);
  const current = stages.find((st, k) => k >= furthest && !st.complete) ?? stages.find((st) => !st.complete) ?? stages[stages.length - 1];
  const next = current.steps.find((x) => !x.done);
  const done = stages.reduce((a, st) => a + st.done, 0), total = stages.reduce((a, st) => a + st.total, 0);
  return { stages, current, next, done, total, finished: done === total };
}

/** Ticks or unticks a manual step; returns the new `venta_pasos` value. */
export function toggleStep(property: AppRecord, key: string, today: string): Record<string, string> {
  const marks = ticked(property);
  if (marks[key]) delete marks[key]; else marks[key] = today;
  return marks;
}

// ── Savings ────────────────────────────────────────────────────────────────
export const VAT = 0.21;
export interface Plan { key: 'basico' | 'apoyo'; name: string; fee: number; pitch: string; includes: string[] }
// Fees are the owner's decision; change them here and every screen follows.
export const PLANS: Plan[] = [
  { key: 'basico', name: 'Básico', fee: 490, pitch: 'Lo gestionas todo tú, con la herramienta y las plantillas.', includes: ['Panel de tu venta', 'Tour virtual con asistente', 'Interesados y visitas', 'Checklist y plantillas'] },
  { key: 'apoyo', name: 'Con apoyo', fee: 1490, pitch: 'Lo mismo, y te acompañamos en los momentos clave.', includes: ['Todo lo del Básico', 'Revisión de la oferta', 'Revisión del contrato de arras', 'Llamada antes de la notaría'] },
];
export const AGENCY_RATE = { min: 0.02, max: 0.07, typical: 0.04 };

/** What an agency would charge: a percentage of the price plus 21 % VAT. */
export const agencyFee = (price: number, rate = AGENCY_RATE.typical) => Math.max(0, price) * Math.min(0.15, Math.max(0, rate)) * (1 + VAT);
export function savings(price: number, rate = AGENCY_RATE.typical, plan: Plan = PLANS[0]) {
  const agency = Math.round(agencyFee(price, rate));
  return { agency, ours: plan.fee, saved: Math.max(0, agency - plan.fee) };
}
