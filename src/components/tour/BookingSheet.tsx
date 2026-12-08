import { useMemo, useState } from 'react';
import { CalendarCheck, X } from 'lucide-react';
import type { TourText } from '@/i18n/tour';
import { book, TourError } from '@/lib/tour/tourApi';

// Book a viewing without chatting: pick a free slot, leave name and phone.
export function BookingSheet({ token, session, slots, language, text, onClose, onBooked }: {
  token: string; session: string; slots: string[]; language: 'en' | 'es'; text: TourText; onClose: () => void; onBooked: (slot: string) => void;
}) {
  const [slot, setSlot] = useState('');
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [done, setDone] = useState(false);
  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of slots) { const d = s.slice(0, 10); m.set(d, [...(m.get(d) ?? []), s]); }
    return [...m];
  }, [slots]);
  const dayLabel = (ymd: string) => new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00`));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !/^[+\d][\d\s().-]{5,}$/.test(phone.trim())) { setError(text.needContact); return; }
    if (!slot) { setError(text.pickSlot); return; }
    setBusy(true); setError('');
    try {
      const r = await book(token, session, slot, name.trim(), phone.trim(), email.trim() || undefined);
      if (!r.ok) throw new TourError(r.error ?? 'failed');
      setDone(true); onBooked(slot);
    } catch { setError(text.bookError); } finally { setBusy(false); }
  };

  return <div role="dialog" aria-modal="true" aria-label={text.bookViewing} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm md:items-center" onClick={onClose}>
    <div onClick={(e) => e.stopPropagation()} className="max-h-[92svh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 text-neutral-900 shadow-2xl md:max-w-lg md:rounded-3xl md:p-7">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">{text.bookViewing}</h2>
        <button type="button" onClick={onClose} aria-label={text.close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-neutral-100"><X className="h-5 w-5" /></button></div>
      {done ? <div className="space-y-4 py-6 text-center"><CalendarCheck className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" /><p className="text-lg font-semibold">{text.booked}</p><p className="text-sm text-neutral-600">{slot.replace(' ', ' · ')}</p>
        <button type="button" onClick={onClose} className="min-h-11 rounded-full bg-neutral-900 px-6 text-sm font-semibold text-white">{text.close}</button></div>
      : <form onSubmit={submit} className="space-y-4">
        {!days.length ? <p className="rounded-xl bg-neutral-100 p-3 text-sm">{text.noSlots}</p> : <fieldset>
          <legend className="mb-2 text-sm font-semibold">{text.pickSlot}</legend>
          <div className="space-y-3">{days.map(([d, list]) => <div key={d}><p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500">{dayLabel(d)}</p>
            <div className="flex flex-wrap gap-1.5">{list.map((s) => <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)}
              className={`min-h-11 rounded-xl border px-4 text-sm font-semibold tabular-nums transition ${slot === s ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 hover:border-neutral-500'}`}>{s.slice(11)}</button>)}</div></div>)}</div>
        </fieldset>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">{text.name}<input required value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-neutral-200 px-3" /></label>
          <label className="block text-sm font-medium">{text.phone}<input required value={phone} maxLength={30} type="tel" autoComplete="tel" onChange={(e) => setPhone(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-neutral-200 px-3" /></label>
        </div>
        <label className="block text-sm font-medium">{text.email}<input value={email} maxLength={120} type="email" autoComplete="email" onChange={(e) => setEmail(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-neutral-200 px-3" /></label>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button disabled={busy || !days.length} className="min-h-12 w-full rounded-full bg-[#b41636] text-sm font-semibold text-white transition hover:bg-[#810d25] disabled:opacity-50">{busy ? text.booking : text.confirm}</button>
        <p className="text-center text-xs text-neutral-500">{text.privacy}</p>
      </form>}
    </div>
  </div>;
}
