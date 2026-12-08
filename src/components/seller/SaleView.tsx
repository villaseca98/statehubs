import { useMemo, useState } from 'react';
import { ArrowRight, Check, Circle, Sparkles } from 'lucide-react';
import type { AppRecord, RecordData } from '@shared/blueprint/types';
import { saleProgress, STEPS_KEY, toggleStep } from '@shared/blueprint/seller';
import type { StageKey, StepState } from '@shared/blueprint/seller';
import { SavingsCard } from './SavingsCard';

const border = { borderColor: 'var(--crm-border)' };
const surface = { ...border, background: 'var(--crm-surface)' };
const eur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export type SellerTarget = NonNullable<StepState['action']>;

/** «Mi venta»: where the sale is, the one thing to do next, and what the owner keeps. */
export function SaleView({ property, records, now, readOnly, onUpdate, onGo }: {
  property: AppRecord; records: AppRecord[]; now: Date; readOnly: boolean;
  onUpdate: (id: string, patch: RecordData) => void; onGo: (target: SellerTarget) => void;
}) {
  const p = useMemo(() => saleProgress({ property, records, now }), [property, records, now]);
  const [viewing, setViewing] = useState<StageKey | null>(null);
  const stage = p.stages.find((s) => s.key === (viewing ?? p.current.key))!;
  const tick = (key: string) => { if (!readOnly) onUpdate(property.id, { [STEPS_KEY]: toggleStep(property, key, ymd(now)) as unknown as RecordData[string] }); };
  const title = String(property.data.titulo || property.data.zona || property.data.direccion || 'Tu casa');
  const price = typeof property.data.precio === 'number' ? property.data.precio : 0;
  const pct = Math.round((p.done / p.total) * 100);
  const currentIndex = p.stages.findIndex((s) => s.key === p.current.key);

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[.16em]" style={{ color: 'var(--crm-primary)' }}>Mi venta</p>
        <h1 className="truncate text-2xl font-semibold md:text-3xl">{title}</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--crm-muted)' }}>{price ? `${eur(price)} · ` : ''}{p.finished ? '¡Venta terminada!' : `Paso ${currentIndex + 1} de ${p.stages.length}: ${p.current.label}`}</p>
      </div>
      <div className="flex items-center gap-3" aria-label={`${pct} % del camino hecho`}>
        <div className="relative h-14 w-14">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90" aria-hidden="true"><circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" style={{ stroke: 'var(--crm-soft)' }} /><circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(pct / 100) * 97.4} 97.4`} style={{ stroke: 'var(--crm-primary)' }} /></svg>
          <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{pct} %</span>
        </div>
        <span className="text-sm" style={{ color: 'var(--crm-muted)' }}>{p.done} de {p.total} hechos</span>
      </div>
    </header>

    {/* The road to the notary */}
    <nav aria-label="Pasos de la venta" className="sh-scroll-x">
      <ol className="flex min-w-[560px] items-center">
        {p.stages.map((s, i) => {
          const on = s.key === stage.key, cur = s.key === p.current.key;
          return <li key={s.key} className="flex flex-1 items-center last:flex-none">
            <button type="button" onClick={() => setViewing(s.key === p.current.key ? null : s.key)} aria-current={cur ? 'step' : undefined} aria-pressed={on}
              className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold transition hover:bg-[var(--crm-soft)]">
              <span className="grid h-10 w-10 place-items-center rounded-full border-2 text-sm tabular-nums transition"
                style={s.complete ? { background: 'var(--crm-primary)', borderColor: 'var(--crm-primary)', color: 'var(--crm-primary-text)' } : cur ? { borderColor: 'var(--crm-primary)', color: 'var(--crm-primary)', boxShadow: '0 0 0 4px color-mix(in srgb, var(--crm-primary) 18%, transparent)' } : { borderColor: 'var(--crm-border)', color: 'var(--crm-muted)' }}>
                {s.complete ? <Check className="h-5 w-5" aria-hidden="true" /> : i + 1}
              </span>
              <span style={{ color: on ? 'var(--crm-text)' : 'var(--crm-muted)' }}>{s.label}</span>
            </button>
            {i < p.stages.length - 1 && <span aria-hidden="true" className="mx-1 h-0.5 flex-1 rounded-full" style={{ background: s.complete ? 'var(--crm-primary)' : 'var(--crm-border)' }} />}
          </li>;
        })}
      </ol>
    </nav>

    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        {/* The one thing to do now */}
        {p.next && !viewing && <section aria-labelledby="siguiente" className="overflow-hidden rounded-[22px] p-5 text-white shadow-sm" style={{ background: 'linear-gradient(135deg, #14532d, #15803d)' }}>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/75"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Tu siguiente paso</p>
          <h2 id="siguiente" className="mt-2 text-xl font-semibold">{p.next.label}</h2>
          <p className="mt-1 text-sm text-white/85">{p.next.help}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {p.next.action && <button type="button" onClick={() => onGo(p.next!.action!)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50">Ir ahora<ArrowRight className="h-4 w-4" /></button>}
            {!readOnly && <button type="button" onClick={() => tick(p.next!.key)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/40 px-5 text-sm font-semibold transition hover:bg-white/10"><Check className="h-4 w-4" />Ya lo he hecho</button>}
          </div>
        </section>}
        {p.finished && <section className="rounded-[22px] border p-5" style={surface}><h2 className="text-xl font-semibold">¡Enhorabuena, has vendido tu casa!</h2><p className="mt-1 text-sm" style={{ color: 'var(--crm-muted)' }}>Recuerda cambiar de titular los suministros y presentar la plusvalía municipal.</p></section>}

        {/* The steps of the stage */}
        <section aria-labelledby="etapa" className="rounded-[22px] border p-5" style={surface}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="etapa" className="text-base font-semibold">{stage.label}</h2>
            <span className="text-xs tabular-nums" style={{ color: 'var(--crm-muted)' }}>{stage.done}/{stage.total}</span>
          </div>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--crm-muted)' }}>{stage.goal}</p>
          <ul className="mt-4 space-y-2">{stage.steps.map((step) => <li key={step.key} className="flex items-start gap-3 rounded-2xl border p-3" style={{ ...border, background: step.done ? 'var(--crm-soft)' : 'var(--crm-bg)' }}>
            <button type="button" role="checkbox" aria-checked={step.done} aria-label={step.label} disabled={readOnly || step.automatic} onClick={() => tick(step.key)}
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition disabled:cursor-default"
              style={step.done ? { background: 'var(--crm-primary)', borderColor: 'var(--crm-primary)', color: 'var(--crm-primary-text)' } : { borderColor: 'var(--crm-border)' }}>
              {step.done ? <Check className="h-4 w-4" aria-hidden="true" /> : <Circle className="h-3 w-3 opacity-0" aria-hidden="true" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${step.done ? 'line-through decoration-1 opacity-70' : ''}`}>{step.label}</p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--crm-muted)' }}>{step.automatic ? 'Hecho: lo hemos visto en tus datos.' : step.on ? `Marcado el ${new Date(`${step.on}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.` : step.help}</p>
            </div>
            {step.action && !step.done && <button type="button" onClick={() => onGo(step.action!)} className="shrink-0 rounded-full px-3 py-2 text-xs font-semibold hover:bg-[var(--crm-soft)]" style={{ color: 'var(--crm-primary)' }}>Ir</button>}
          </li>)}</ul>
          {viewing && <button type="button" onClick={() => setViewing(null)} className="mt-4 text-sm font-semibold underline-offset-4 hover:underline" style={{ color: 'var(--crm-primary)' }}>Volver al paso actual</button>}
        </section>
      </div>
      <SavingsCard key={price} price={price} />
    </div>
  </div>;
}
