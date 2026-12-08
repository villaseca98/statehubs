// The assistant that lives inside a public property tour. Pure: it builds the
// system prompt and the tool list, and turns tool input into CRM writes. The
// `crm-tour` edge function does the model call and the database writes.
import { monthlyPayment, questionTopic, stripControl } from './tour.ts';
import type { PublicFacts, TourRoom } from './tour.ts';

export interface TourChatMessage { role: 'user' | 'assistant'; content: string }
export const MAX_TURNS = 24;
export const MAX_CHARS = 1000;

/** Keeps the last turns, alternating, starting and ending with the buyer, with bounded size. */
export function cleanHistory(raw: unknown): TourChatMessage[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: TourChatMessage[] = [];
  for (const m of list.slice(-MAX_TURNS)) {
    if (!m || typeof m !== 'object') continue;
    const role = (m as { role?: unknown }).role === 'assistant' ? 'assistant' : 'user';
    const content = typeof (m as { content?: unknown }).content === 'string' ? stripControl((m as { content: string }).content, '', true).trim().slice(0, MAX_CHARS) : '';
    if (!content) continue;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += `\n${content}`;
    else out.push({ role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.at(-1)?.role === 'user' ? out : [];
}

export interface PromptInput {
  facts: PublicFacts; title: string; agency: string; agentName: string; language: 'es' | 'en';
  rooms: Pick<TourRoom, 'id' | 'name' | 'note'>[]; currentRoom?: string; slots: string[]; known: Record<string, string>;
}

export function systemPrompt(p: PromptInput): string {
  const price = typeof p.facts.precio === 'number' ? p.facts.precio : 0;
  const pay = price ? Math.round(monthlyPayment(price)) : 0;
  const where = p.rooms.find((r) => r.id === p.currentRoom)?.name;
  return [
    `You are ${p.agentName}, the assistant of ${p.agency || 'the agency'} inside the virtual tour of one property: "${p.title}".`,
    `Reply in ${p.language === 'es' ? 'Spanish from Spain' : 'the language the buyer writes in (default English)'}, warm and concise: at most 70 words, plain text, no markdown or lists.`,
    'Only state facts from PROPERTY or ROOMS. If something is not there, say you will ask the agent and they will reply the same day. Never invent prices, fees, dates, legal or technical facts. Never promise a discount; the owner decides on offers.',
    'Goal: answer the question, then, naturally and one at a time, learn the buyer\'s budget, whether they have mortgage pre-approval or cash, their timeline, and whether they need to sell a home first. Call save_lead whenever you learn something new (also their name, phone or email when they give it).',
    'If they want to see it in person, ask for name and phone, then call book_viewing with one of the FREE SLOTS exactly as written. Confirm the time in your reply. If no slot fits, offer to have the agent call them and call save_lead with that request.',
    'Do not ask for ID numbers, bank details or anything sensitive. If they ask for a person, say the agent will call and save the lead.',
    `PROPERTY: ${JSON.stringify(p.facts)}`,
    pay ? `Indicative mortgage: about ${pay} per month with 20% down, 30 years at 3% (an estimate, the bank decides).` : '',
    `ROOMS: ${JSON.stringify(p.rooms.map((r) => ({ name: r.name, ...(r.note ? { note: r.note } : {}) })))}`,
    where ? `The buyer is currently looking at: ${where}.` : '',
    `FREE SLOTS (local time): ${p.slots.length ? p.slots.join(', ') : 'none this week'}`,
    Object.keys(p.known).length ? `ALREADY KNOWN about this buyer: ${JSON.stringify(p.known)}` : '',
  ].filter(Boolean).join('\n');
}

export const TOUR_TOOLS = [
  {
    name: 'save_lead',
    description: 'Save what you learned about the buyer. Send only fields you learned; leave the rest out.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' },
        budget: { type: 'number', description: 'Maximum budget in the property currency' },
        financing: { type: 'string', enum: ['cash', 'preapproved', 'needs_mortgage', 'unknown'] },
        timeline: { type: 'string', enum: ['now', 'three_months', 'later', 'browsing'] },
        sells_first: { type: 'boolean', description: 'Needs to sell a home before buying' },
        wants_call: { type: 'boolean' },
      },
    },
  },
  {
    name: 'book_viewing',
    description: 'Book an in-person viewing in one of the FREE SLOTS.',
    input_schema: {
      type: 'object',
      properties: { slot: { type: 'string', description: 'Exactly one of the FREE SLOTS' }, name: { type: 'string' }, phone: { type: 'string' } },
      required: ['slot', 'name', 'phone'],
    },
  },
] as const;

export interface LeadPatch { name?: string; phone?: string; email?: string; budget?: number; financing?: string; timeline?: string; sells_first?: boolean; wants_call?: boolean }
const s = (v: unknown, max = 80) => (typeof v === 'string' ? stripControl(v).replace(/[<>]/g, '').trim().slice(0, max) : undefined);

/** Validates tool input from the model. Anything odd is dropped. */
export function cleanLead(input: unknown): LeadPatch {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out: LeadPatch = {};
  const name = s(o.name, 60); if (name) out.name = name;
  const phone = s(o.phone, 30); if (phone && /^[+\d][\d\s().-]{5,}$/.test(phone)) out.phone = phone;
  const email = s(o.email, 120); if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) out.email = email.toLowerCase();
  if (typeof o.budget === 'number' && o.budget > 0 && o.budget < 1e9) out.budget = Math.round(o.budget);
  if (['cash', 'preapproved', 'needs_mortgage', 'unknown'].includes(String(o.financing))) out.financing = String(o.financing);
  if (['now', 'three_months', 'later', 'browsing'].includes(String(o.timeline))) out.timeline = String(o.timeline);
  if (typeof o.sells_first === 'boolean') out.sells_first = o.sells_first;
  if (typeof o.wants_call === 'boolean') out.wants_call = o.wants_call;
  return out;
}

/** Qualified = budget known and either financing or a timeline known: enough for the agent to act on. */
export const isQualified = (l: LeadPatch) => !!l.budget && (!!l.financing && l.financing !== 'unknown' || !!l.timeline && l.timeline !== 'browsing');

const TIMELINE: Record<string, string> = { now: 'ya', three_months: 'tres_meses', later: 'mas_adelante', browsing: 'mirando' };
const FINANCING: Record<string, string> = { cash: 'Compra al contado', preapproved: 'Hipoteca preaprobada', needs_mortgage: 'Necesita hipoteca', unknown: 'Financiación sin confirmar' };

/** CRM record data for the contact and the conversation, in the app's own field keys. */
export function leadRecords(l: LeadPatch, ctx: { propertyId: string; title: string; now: string; transcript: string }) {
  const notes = [l.financing && FINANCING[l.financing], l.sells_first === true ? 'Tiene que vender antes' : '', l.wants_call ? 'Pide que le llamen' : ''].filter(Boolean).join(' · ');
  const qualified = isQualified(l);
  const contact: Record<string, unknown> = {
    nombre: l.name || 'Visitante del tour', tipo: 'comprador', temperatura: qualified ? 'caliente' : 'templado', origen: 'web',
    proxima_accion: l.wants_call ? `Llamar · interesado en ${ctx.title}` : `Seguir · tour de ${ctx.title}`,
    ...(l.phone ? { telefono: l.phone } : {}), ...(l.email ? { email: l.email } : {}), ...(l.budget ? { presupuesto: l.budget } : {}),
    ...(qualified ? { match_qualified: true } : {}), ...(notes ? { notas: notes } : {}),
  };
  const conversation: Record<string, unknown> = {
    usuario: l.name || 'Visitante del tour', ...(l.name ? { nombre: l.name } : {}), canal: 'web_chat', interes: 'comprar',
    estado: qualified ? 'cualificado' : l.wants_call ? 'humano' : 'en_curso', inmueble: ctx.propertyId,
    ...(l.budget ? { presupuesto: l.budget } : {}), ...(l.timeline ? { plazo: TIMELINE[l.timeline] } : {}),
    ultima_actividad: ctx.now, transcripcion: ctx.transcript, resumen: notes || undefined,
  };
  return { contact, conversation, qualified };
}

/** "[HH:MM] Comprador: …" lines, the format the CRM inbox reads. */
export function transcript(history: TourChatMessage[], reply: string, hhmm: string): string {
  return [...history, { role: 'assistant' as const, content: reply }].map((m) => `[${hhmm}] ${m.role === 'user' ? 'Comprador' : 'Asistente'}: ${m.content.replace(/\n+/g, ' ')}`).join('\n').slice(-12000);
}

export { questionTopic };
