import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, Check, Copy, Info, Plus, ThumbsUp } from 'lucide-react';
import type { AppRecord, RecordData } from '@shared/blueprint/types';
import { FUNNEL, listingFunnel, PORTALS, SOURCE_LABEL, STATS_KEY, upsertPortalStat, weekStart } from '@shared/blueprint/funnel';
import type { PageEvent, Source } from '@shared/blueprint/funnel';
import { parseTour } from '@shared/blueprint/tour';
import { supabase } from '@/lib/supabase';
import { isLocalApp } from '@/lib/crm/localApi';

const border = { borderColor: 'var(--crm-border)' };
const surface = { ...border, background: 'var(--crm-surface)' };
const muted = { color: 'var(--crm-muted)' };
const num = (n: number) => new Intl.NumberFormat('es-ES').format(n);
const rate = (a: number, b: number) => (b ? `${(a / b * 100).toLocaleString('es-ES', { maximumFractionDigits: a / b < 0.1 ? 1 : 0 })} %` : '–');
const shortWeek = (ymd: string) => new Date(`${ymd}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const LINK_SOURCES: Source[] = ['idealista', 'fotocasa', 'habitaclia', 'milanuncios', 'redes'];

/** Own-page events of the home for the last weeks (RLS: only the owner's app). Local and sample homes have none. */
function usePageEvents(property: AppRecord, appId?: string): PageEvent[] {
  const [events, setEvents] = useState<PageEvent[]>([]);
  const online = !!supabase && !!appId && !isLocalApp(appId) && !property.is_sample;
  useEffect(() => {
    let live = true;
    if (!online || !supabase) { setEvents([]); return; }
    const since = new Date(Date.now() - 56 * 864e5).toISOString();
    supabase.from('crm_tour_events').select('kind, session, source, created_at').eq('record_id', property.id).in('kind', ['view', 'call', 'whatsapp', 'form']).gte('created_at', since).limit(20000)
      .then(({ data }) => { if (live) setEvents((data ?? []) as PageEvent[]); });
    return () => { live = false; };
  }, [property.id, online]);
  return events;
}

/** «Cómo va tu anuncio»: the funnel from views to offers, per source, by week, with plain warnings. */
export function PerformancePanel({ property, records, now, readOnly, appId, onUpdate }: {
  property: AppRecord; records: AppRecord[]; now: Date; readOnly: boolean; appId?: string;
  onUpdate: (id: string, patch: RecordData) => void;
}) {
  const events = usePageEvents(property, appId);
  const f = useMemo(() => listingFunnel({ property, records, events, now }), [property, records, events, now]);
  const [adding, setAdding] = useState(false);
  const top = Math.max(1, f.totals.visitas, ...FUNNEL.map((s) => f.totals[s.key]));
  const weekTop = Math.max(1, ...f.weeks.map((w) => w.visitas));
  const tour = parseTour(property.data.statehubs_tour);

  return <section aria-labelledby="rendimiento" className="rounded-[22px] border p-5" style={surface}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="rendimiento" className="flex items-center gap-2 text-base font-semibold"><BarChart3 className="h-4 w-4" style={{ color: 'var(--crm-primary)' }} aria-hidden="true" />Cómo va tu anuncio</h2>
      {!readOnly && <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition hover:bg-[var(--crm-soft)]" style={border}><Plus className="h-4 w-4" aria-hidden="true" />Apuntar visitas de un portal</button>}
    </div>

    {adding && <StatForm now={now} onSave={(s) => { onUpdate(property.id, { [STATS_KEY]: upsertPortalStat(property, s) as unknown as RecordData[string] }); setAdding(false); }} onCancel={() => setAdding(false)} />}

    {/* Funnel */}
    <ol className="mt-4 space-y-2" aria-label="Embudo del anuncio">
      {FUNNEL.map((s, i) => {
        const v = f.totals[s.key], prev = i ? f.totals[FUNNEL[i - 1].key] : 0;
        return <li key={s.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate" style={muted}>{s.label}</span>
          <span className="h-7 overflow-hidden rounded-full" style={{ background: 'var(--crm-soft)' }}>
            <span className="block h-full rounded-full transition-all" style={{ width: `${Math.max(v ? 3 : 0, (v / top) * 100)}%`, background: 'var(--crm-primary)', opacity: 1 - i * 0.13 }} />
          </span>
          <span className="w-20 text-right tabular-nums"><b>{num(v)}</b>{i > 0 && prev > 0 && <span className="ml-1 text-xs" style={muted}>{rate(v, prev)}</span>}</span>
        </li>;
      })}
    </ol>

    {/* Alerts */}
    {f.alerts.length > 0 && <ul className="mt-4 space-y-2">{f.alerts.map((a) => {
      const Icon = a.level === 'warn' ? AlertTriangle : a.level === 'good' ? ThumbsUp : Info;
      const tone = a.level === 'warn' ? { background: '#fef3c7', color: '#78350f' } : a.level === 'good' ? { background: '#dcfce7', color: '#14532d' } : { background: 'var(--crm-soft)', color: 'var(--crm-text)' };
      return <li key={a.text} className="flex items-start gap-2 rounded-2xl px-3 py-2.5 text-sm" style={tone}><Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{a.text}</li>;
    })}</ul>}

    {/* By source */}
    {f.sources.length > 0 && <div className="sh-scroll-x mt-5">
      <table className="w-full min-w-[520px] text-sm">
        <caption className="pb-2 text-left text-xs font-semibold uppercase tracking-wider" style={muted}>De dónde vienen</caption>
        <thead><tr className="text-left text-xs" style={muted}><th className="py-1.5 font-medium">Origen</th>{FUNNEL.map((s) => <th key={s.key} className="py-1.5 text-right font-medium">{s.label.replace('Visitas al anuncio', 'Visitas').replace('Visitas a la casa', 'Visitas casa')}</th>)}</tr></thead>
        <tbody>{f.sources.map((r) => <tr key={r.source} className="border-t" style={border}>
          <th scope="row" className="py-2 text-left font-semibold">{SOURCE_LABEL[r.source]}</th>
          {FUNNEL.map((s) => <td key={s.key} className="py-2 text-right tabular-nums">{num(r[s.key])}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}

    {/* Weekly trend */}
    {!f.empty && <div className="mt-5">
      <p className="text-xs font-semibold uppercase tracking-wider" style={muted}>Semana a semana</p>
      <div className="mt-2 grid grid-cols-6 items-end gap-2" role="img" aria-label={`Visitas por semana: ${f.weeks.map((w) => `${shortWeek(w.semana)} ${w.visitas}`).join(', ')}`}>
        {f.weeks.map((w) => <div key={w.semana} className="flex flex-col items-center gap-1">
          <span className="text-[11px] tabular-nums" style={muted}>{w.visitas ? num(w.visitas) : ''}</span>
          <span className="w-full rounded-t-lg" style={{ height: `${Math.max(4, (w.visitas / weekTop) * 72)}px`, background: w.semana === weekStart(now) ? 'var(--crm-primary)' : 'color-mix(in srgb, var(--crm-primary) 35%, transparent)' }} />
          <span className="text-[11px]" style={muted}>{shortWeek(w.semana)}</span>
          <span className="text-[11px] tabular-nums" title="Piden información">{w.solicitudes ? `${w.solicitudes} ✉` : ''}</span>
        </div>)}
      </div>
    </div>}

    {tour.published && tour.token && <TrackedLinks token={tour.token} />}
  </section>;
}

function StatForm({ now, onSave, onCancel }: { now: Date; onSave: (s: { semana: string; fuente: Source; visitas: number; contactos: number }) => void; onCancel: () => void }) {
  const [semana, setSemana] = useState(weekStart(now));
  const [fuente, setFuente] = useState<Source>('idealista');
  const [visitas, setVisitas] = useState('');
  const [contactos, setContactos] = useState('');
  const field = 'mt-1 min-h-11 w-full rounded-xl border px-3 text-sm';
  return <form className="mt-4 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2" style={{ ...border, background: 'var(--crm-bg)' }}
    onSubmit={(e) => { e.preventDefault(); onSave({ semana, fuente, visitas: Number(visitas) || 0, contactos: Number(contactos) || 0 }); }}>
    <p className="text-sm sm:col-span-2" style={muted}>Mira las estadísticas de tu anuncio en el portal y copia aquí los números de la semana.</p>
    <label className="text-sm font-medium">Portal<select value={fuente} onChange={(e) => setFuente(e.target.value as Source)} className={field} style={border}>{PORTALS.map((p) => <option key={p} value={p}>{SOURCE_LABEL[p]}</option>)}</select></label>
    <label className="text-sm font-medium">Semana del<input type="date" value={semana} onChange={(e) => setSemana(e.target.value || weekStart(now))} className={field} style={border} required /></label>
    <label className="text-sm font-medium">Visitas al anuncio<input inputMode="numeric" pattern="[0-9]*" value={visitas} onChange={(e) => setVisitas(e.target.value.replace(/\D/g, ''))} className={field} style={border} placeholder="Ej.: 240" /></label>
    <label className="text-sm font-medium">Contactos o mensajes<input inputMode="numeric" pattern="[0-9]*" value={contactos} onChange={(e) => setContactos(e.target.value.replace(/\D/g, ''))} className={field} style={border} placeholder="Ej.: 3" /></label>
    <div className="flex gap-2 sm:col-span-2">
      <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold" style={{ background: 'var(--crm-primary)', color: 'var(--crm-primary-text)' }}><Check className="h-4 w-4" aria-hidden="true" />Guardar</button>
      <button type="button" onClick={onCancel} className="min-h-11 rounded-full px-4 text-sm font-semibold hover:bg-[var(--crm-soft)]">Cancelar</button>
    </div>
  </form>;
}

/** One link per portal: pasting it in each listing tells us where each visitor came from. */
function TrackedLinks({ token }: { token: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const base = `${typeof window !== 'undefined' ? window.location.origin : ''}/v/${token}`;
  const copy = (src: string, url: string) => { void navigator.clipboard?.writeText(url).then(() => { setCopied(src); setTimeout(() => setCopied(null), 1600); }); };
  return <div className="mt-5">
    <p className="text-xs font-semibold uppercase tracking-wider" style={muted}>Tus enlaces para cada sitio</p>
    <p className="mt-1 text-sm" style={muted}>Pon en cada anuncio su enlace al tour. Así sabremos de dónde viene cada visita.</p>
    <ul className="mt-2 grid gap-2 sm:grid-cols-2">{LINK_SOURCES.map((s) => {
      const url = `${base}?src=${s}`;
      return <li key={s}><button type="button" onClick={() => copy(s, url)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-sm hover:bg-[var(--crm-soft)]" style={border}>
        <span className="font-semibold">{SOURCE_LABEL[s]}</span>
        <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--crm-primary)' }}>{copied === s ? <><Check className="h-3.5 w-3.5" />Copiado</> : <><Copy className="h-3.5 w-3.5" />Copiar enlace</>}</span>
      </button></li>;
    })}</ul>
  </div>;
}
