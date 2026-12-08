import { useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { AGENCY_RATE, PLANS, savings } from '@shared/blueprint/seller';

const eur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

/** «Comisión de agencia vs StateHubs»: the same numbers on the public page and inside the app. */
export function SavingsCard({ price: initialPrice, editablePrice = false, tone = 'crm' }: { price: number; editablePrice?: boolean; tone?: 'crm' | 'public' }) {
  const [price, setPrice] = useState(initialPrice || 300000);
  const [rate, setRate] = useState(AGENCY_RATE.typical);
  const [planKey, setPlanKey] = useState(PLANS[0].key);
  const plan = PLANS.find((p) => p.key === planKey)!;
  const r = savings(price, rate, plan);
  const crm = tone === 'crm';
  const card = crm ? { background: 'var(--crm-surface)', borderColor: 'var(--crm-border)', color: 'var(--crm-text)' } : undefined;
  const muted = crm ? { color: 'var(--crm-muted)' } : undefined;
  const max = Math.max(r.agency, 1);

  return <section aria-labelledby="ahorro-title" className={`rounded-[22px] border p-5 ${crm ? '' : 'border-neutral-200 bg-white text-neutral-900 shadow-sm'}`} style={card}>
    <div className="flex items-center gap-2">
      <PiggyBank className="h-5 w-5 text-emerald-600" aria-hidden="true" />
      <h2 id="ahorro-title" className="text-base font-semibold">Lo que te quedas tú</h2>
    </div>
    <p className="mt-3 text-3xl font-semibold tabular-nums text-emerald-700 md:text-4xl">{eur(r.saved)}</p>
    <p className={`mt-1 text-sm ${crm ? '' : 'text-neutral-600'}`} style={muted}>que no pagas de comisión, desde el primer día y vendas cuando vendas.</p>

    <div className="mt-5 space-y-3" aria-hidden="true">
      <div><div className="flex justify-between text-sm"><span>Agencia ({(rate * 100).toLocaleString('es-ES')} % + IVA)</span><span className="font-semibold tabular-nums">{eur(r.agency)}</span></div>
        <div className="mt-1 h-3 rounded-full bg-red-500/80" style={{ width: '100%' }} /></div>
      <div><div className="flex justify-between text-sm"><span>StateHubs {plan.name}</span><span className="font-semibold tabular-nums">{eur(r.ours)}</span></div>
        <div className="mt-1 h-3 rounded-full bg-emerald-600" style={{ width: `${Math.max(2, (r.ours / max) * 100)}%` }} /></div>
    </div>
    <p className="sr-only">Una agencia cobraría {eur(r.agency)}. StateHubs {plan.name} cuesta {eur(r.ours)}. Ahorras {eur(r.saved)}.</p>

    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      {editablePrice && <label className="block text-sm font-medium sm:col-span-2">Precio de tu casa
        <input type="number" inputMode="numeric" min={0} step={5000} value={price || ''} onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))}
          className={`mt-1 block min-h-11 w-full rounded-xl border px-3 text-base tabular-nums ${crm ? '' : 'border-neutral-300'}`} style={crm ? { borderColor: 'var(--crm-border)', background: 'var(--crm-bg)' } : undefined} /></label>}
      <label className="block text-sm font-medium">Comisión de la agencia: {(rate * 100).toLocaleString('es-ES')} %
        <input type="range" min={AGENCY_RATE.min * 100} max={AGENCY_RATE.max * 100} step={0.5} value={rate * 100} onChange={(e) => setRate(Number(e.target.value) / 100)} className="mt-2 block w-full accent-emerald-600" /></label>
      <fieldset><legend className="text-sm font-medium">Tu plan</legend>
        <div className="mt-1 flex rounded-full border p-1" style={crm ? { borderColor: 'var(--crm-border)' } : undefined}>
          {PLANS.map((p) => <button key={p.key} type="button" aria-pressed={p.key === planKey} onClick={() => setPlanKey(p.key)}
            className={`min-h-9 flex-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold ${p.key === planKey ? 'bg-emerald-600 text-white' : ''}`}>{p.name} · {eur(p.fee)}</button>)}
        </div></fieldset>
    </div>
    <p className={`mt-4 text-xs ${crm ? '' : 'text-neutral-500'}`} style={muted}>Tarifa fija y cerrada, IVA incluido. Las agencias suelen cobrar entre el 3 y el 7 % más IVA. No prometemos que tu casa se venda: prometemos que no pagas comisión y que lo tendrás todo organizado.</p>
  </section>;
}
