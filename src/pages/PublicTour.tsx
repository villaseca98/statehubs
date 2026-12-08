import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BedDouble, Bath, CalendarDays, Info, MapPin, Ruler } from 'lucide-react';
import { monthlyPayment } from '@shared/blueprint/tour';
import { useI18n } from '@/i18n';
import { useTourText } from '@/i18n/tour';
import { LanguageSelector } from '@/components/brand/LanguageSelector';
import { TourPlayer } from '@/components/tour/TourPlayer';
import { AgentChat } from '@/components/tour/AgentChat';
import { BookingSheet } from '@/components/tour/BookingSheet';
import { imageUrl, loadTour, sendEvent, sessionId } from '@/lib/tour/tourApi';
import type { LoadedTour } from '@/lib/tour/tourApi';
import { sampleImage } from '@/lib/tour/samplePanorama';

/** Buyers land here from a listing, WhatsApp or Instagram: /v/<token>. No login. */
export default function PublicTour() {
  const { token = '' } = useParams();
  const { language } = useI18n();
  const text = useTourText();
  const [data, setData] = useState<LoadedTour | null>(null);
  const [failed, setFailed] = useState(false);
  const [room, setRoom] = useState<string>();
  const [booking, setBooking] = useState(false);
  const [slots, setSlots] = useState<string[]>([]);
  const session = useMemo(sessionId, []);
  const since = useRef(Date.now());
  const roomRef = useRef<string>();

  useEffect(() => {
    let live = true;
    loadTour(token).then((d) => { if (!live) return; setData(d); setSlots(d.slots); document.title = `${d.title} · ${text.virtualTour}`; sendEvent(token, session, 'view'); }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  // Time spent per room, sent when the room changes, every 15 s, and on leaving.
  useEffect(() => {
    const flush = () => { const s = Math.round((Date.now() - since.current) / 1000); if (s >= 2 && roomRef.current) sendEvent(token, session, 'time', roomRef.current, s); since.current = Date.now(); };
    const t = window.setInterval(flush, 15000);
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', hide); flush(); };
  }, [token, session]);
  const onRoom = (id: string) => {
    const s = Math.round((Date.now() - since.current) / 1000);
    if (roomRef.current && s >= 2) sendEvent(token, session, 'time', roomRef.current, s);
    since.current = Date.now(); roomRef.current = id; setRoom(id);
    sendEvent(token, session, 'room', id);
  };
  const resolve = (ref?: string) => imageUrl(ref, data?.images ?? {}, sampleImage);
  const booked = (slot: string) => setSlots((s) => s.filter((x) => x !== slot));

  if (failed) return <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-950 px-6 text-center text-white">
    <p className="text-xs font-semibold uppercase tracking-[.2em] text-white/50">{text.virtualTour}</p>
    <h1 className="mt-3 font-serif text-4xl">{text.notFound}</h1><p className="mt-3 max-w-md text-white/70">{text.notFoundHelp}</p>
  </main>;
  if (!data) return <main className="grid min-h-screen place-items-center bg-neutral-950 text-white/70"><span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white motion-reduce:animate-none" aria-label={text.loadingRoom} /></main>;

  const f = data.facts;
  const price = typeof f.precio === 'number' ? f.precio : 0;
  const currency = typeof f.moneda === 'string' ? f.moneda : typeof f.currency === 'string' ? f.currency : 'EUR';
  const fmt = (n: number) => new Intl.NumberFormat(language === 'es' ? 'es-ES' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  const place = [f.barrio, f.zona, f.ciudad].filter((x) => typeof x === 'string' && x).join(', ');
  const chips = [
    typeof f.metros === 'number' && { icon: Ruler, label: `${f.metros} ${text.m2}` },
    typeof f.habitaciones === 'number' && { icon: BedDouble, label: text.beds(f.habitaciones) },
    typeof f.banos === 'number' && { icon: Bath, label: text.baths(f.banos) },
  ].filter(Boolean) as { icon: typeof Ruler; label: string }[];
  const details: [string, string][] = ([
    [text.floor, f.planta], [text.lift, f.ascensor === true ? '✓' : undefined], [text.terrace, f.terraza === true ? '✓' : undefined],
    [text.energy, typeof f.certificado === 'string' ? f.certificado.toUpperCase() : f.certificado_energetico], [text.fees, typeof f.gastos_comunidad === 'number' ? `${fmt(f.gastos_comunidad)}${text.perMonth}` : undefined],
    [text.ibi, typeof f.ibi === 'number' ? fmt(f.ibi) : undefined],
  ] as [string, unknown][]).filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v]) => [k, String(v)]);

  return <div className="min-h-screen bg-white text-neutral-900 lg:flex lg:h-screen lg:overflow-hidden">
    <TourPlayer rooms={data.tour.rooms} start={data.tour.start} plan={data.tour.plan} resolve={resolve} text={text} onRoom={onRoom}
      className="h-[62svh] w-full lg:h-full lg:flex-1"
      overlay={<button type="button" onClick={() => setBooking(true)} className="absolute bottom-16 right-3 z-30 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-neutral-900 shadow-xl transition hover:scale-[1.03] motion-reduce:transform-none md:bottom-20 md:right-5 lg:hidden"><CalendarDays className="h-4 w-4" />{text.bookViewing}</button>} />
    <aside className="flex w-full flex-col lg:h-full lg:w-[420px] lg:shrink-0 lg:border-l lg:border-neutral-200">
      {data.demo && <p className="flex items-start gap-2 bg-amber-50 px-5 py-2.5 text-xs text-amber-900"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{text.demoBanner}</p>}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 lg:p-6">
        <header>
          <div className="flex items-center justify-between gap-3"><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#b41636]">{text.virtualTour}{data.agency ? ` · ${data.agency}` : ''}</p><LanguageSelector /></div>
          <h1 className="mt-2 font-serif text-3xl leading-tight">{data.title}</h1>
          {place && <p className="mt-1 flex items-center gap-1 text-sm text-neutral-500"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{place}</p>}
          {price > 0 && <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="text-3xl font-semibold tabular-nums">{fmt(price)}</p>
            {String(f.operacion ?? '').toLowerCase().startsWith('venta') || !f.operacion ? <p className="pb-1 text-sm text-neutral-500" title={text.mortgageHint}>≈ {fmt(Math.round(monthlyPayment(price)))}{text.perMonth}</p> : null}
          </div>}
          {chips.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">{chips.map(({ icon: Icon, label }) => <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 text-sm"><Icon className="h-4 w-4 text-neutral-500" aria-hidden="true" />{label}</li>)}</ul>}
          {details.length > 0 && <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">{details.map(([k, v]) => <div key={k}><dt className="text-xs text-neutral-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>}
          <button type="button" onClick={() => setBooking(true)} className="mt-5 hidden min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#b41636] text-sm font-semibold text-white transition hover:bg-[#810d25] lg:inline-flex"><CalendarDays className="h-4 w-4" />{text.bookViewing}</button>
        </header>
        <AgentChat token={token} session={session} agentName={data.tour.agentName || 'Lucía'} title={data.title} room={data.tour.rooms.find((r) => r.id === room)?.name} ai={data.ai}
          language={language} text={text} welcome={data.tour.welcome} onBooked={booked} />
        <p className="text-center text-[11px] text-neutral-400">{text.poweredBy}</p>
      </div>
    </aside>
    {booking && <BookingSheet token={token} session={session} slots={slots} language={language} text={text} onClose={() => setBooking(false)} onBooked={booked} />}
  </div>;
}
