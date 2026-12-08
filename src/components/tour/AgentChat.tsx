import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, SendHorizontal, Sparkles } from 'lucide-react';
import type { TourChatMessage } from '@shared/blueprint/tourAgent';
import type { TourText } from '@/i18n/tour';
import { chat, TourError } from '@/lib/tour/tourApi';

// The assistant inside the tour. It knows the room the buyer is in; when it
// books a viewing the CRM gets the appointment and the lead.
export function AgentChat({ token, session, agentName, title, room, ai, language, text, welcome, onBooked }: {
  token: string; session: string; agentName: string; title: string; room?: string; ai: boolean; language: 'en' | 'es'; text: TourText; welcome?: string; onBooked?: (slot: string) => void;
}) {
  const [messages, setMessages] = useState<TourChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = list.current; if (el?.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);

  const send = async (content: string) => {
    const q = content.trim().slice(0, 1000);
    if (!q || busy) return;
    const next = [...messages, { role: 'user' as const, content: q }];
    setMessages(next); setDraft(''); setBusy(true); setError('');
    try {
      const r = await chat(token, session, next, room, language);
      setMessages([...next, { role: 'assistant', content: r.reply }]);
      if (r.booked) { setBooked(r.booked); onBooked?.(r.booked); }
    } catch (e) {
      setError(e instanceof TourError && e.code === 'rate_limited' ? text.rateLimited : e instanceof TourError && e.code === 'ai_unavailable' ? text.aiOff : text.chatError);
      setMessages(messages);
      setDraft(q);
    } finally { setBusy(false); }
  };

  return <section aria-label={text.askAgent(agentName)} className="flex min-h-0 flex-1 flex-col">
    <header className="flex items-center gap-3 px-1 pb-3">
      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e8475f] to-[#b41636] text-base font-semibold text-white shadow-md">{agentName.slice(0, 1)}
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" /></span>
      <span className="min-w-0"><span className="block font-semibold">{agentName}</span><span className="flex items-center gap-1 text-xs text-neutral-500"><Sparkles className="h-3 w-3" aria-hidden="true" />{text.assistantLabel}</span></span>
    </header>
    <div ref={list} role="log" aria-live="polite" className="min-h-[180px] flex-1 space-y-2.5 overflow-y-auto rounded-2xl bg-neutral-50 p-3">
      <Bubble mine={false}>{welcome || text.welcome(agentName, title)}</Bubble>
      {messages.map((m, i) => <Bubble key={i} mine={m.role === 'user'}>{m.content}</Bubble>)}
      {busy && <p className="flex items-center gap-1.5 px-1 text-xs text-neutral-500"><span className="inline-flex gap-1"><Dot d={0} /><Dot d={150} /><Dot d={300} /></span>{text.thinking}</p>}
      {booked && <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"><CalendarCheck className="h-4 w-4" aria-hidden="true" />{text.bookedChat(booked)}</p>}
    </div>
    {!ai && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{text.aiOff}</p>}
    {error && <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
    {ai && !messages.length && <div className="sh-scroll-x mt-2 flex gap-1.5">{text.suggestions.map((s) => <button key={s} type="button" onClick={() => void send(s)} className="min-h-9 shrink-0 rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:border-neutral-400">{s}</button>)}</div>}
    {ai && <form onSubmit={(e) => { e.preventDefault(); void send(draft); }} className="mt-2 flex items-end gap-2">
      <label className="sr-only" htmlFor="tour-chat-input">{text.placeholder}</label>
      <textarea id="tour-chat-input" rows={1} value={draft} maxLength={1000} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(draft); } }}
        placeholder={text.placeholder} className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-neutral-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-neutral-400" />
      <button type="submit" disabled={busy || !draft.trim()} aria-label={text.send} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-neutral-900 text-white transition hover:bg-neutral-700 disabled:opacity-40"><SendHorizontal className="h-4 w-4" /></button>
    </form>}
    <p className="mt-2 px-1 text-[11px] text-neutral-500">{text.aiNote}</p>
  </section>;
}

const Bubble = ({ mine, children }: { mine: boolean; children: React.ReactNode }) =>
  <p className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${mine ? 'ml-auto rounded-br-md bg-neutral-900 text-white' : 'rounded-bl-md bg-white text-neutral-800 shadow-sm ring-1 ring-black/5'}`}>{children}</p>;
const Dot = ({ d }: { d: number }) => <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 motion-reduce:animate-none" style={{ animationDelay: `${d}ms` }} />;
