import { useState } from 'react';
import { Home } from 'lucide-react';
import type { RecordData } from '@shared/blueprint/types';
import { SavingsCard } from './SavingsCard';

const input = 'mt-1 block min-h-11 w-full rounded-xl border px-3 text-base';
const style = { borderColor: 'var(--crm-border)', background: 'var(--crm-bg)' };

/** First screen of particular mode: «¿Qué casa vendes?». The street address stays private. */
export function NewHomeForm({ readOnly, onCreate }: { readOnly: boolean; onCreate: (data: RecordData) => unknown }) {
  const [f, setF] = useState({ direccion: '', zona: '', tipo: 'piso', precio: '', metros: '', habitaciones: '', banos: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v.trim() ? Number(v) : undefined);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || busy || !f.direccion.trim()) return;
    setBusy(true);
    try {
      await onCreate({ direccion: f.direccion.trim(), zona: f.zona.trim(), tipo: f.tipo, operacion: 'venta', estado: 'disponible', moneda: 'EUR',
        ...(num(f.precio) ? { precio: num(f.precio) } : {}), ...(num(f.metros) ? { metros: num(f.metros) } : {}),
        ...(num(f.habitaciones) ? { habitaciones: num(f.habitaciones) } : {}), ...(num(f.banos) ? { banos: num(f.banos) } : {}) });
    } finally { setBusy(false); }
  };
  return <div className="mx-auto grid max-w-5xl items-start gap-6 lg:grid-cols-2">
    <form onSubmit={submit} className="space-y-4 rounded-[22px] border p-5 md:p-6" style={{ borderColor: 'var(--crm-border)', background: 'var(--crm-surface)' }}>
      <Home className="h-8 w-8" style={{ color: 'var(--crm-primary)' }} aria-hidden="true" />
      <div><h1 className="text-2xl font-semibold">¿Qué casa vendes?</h1><p className="mt-1 text-sm" style={{ color: 'var(--crm-muted)' }}>Con esto preparamos tu camino hasta la notaría. Lo puedes cambiar cuando quieras.</p></div>
      <label className="block text-sm font-medium">Dirección (solo la ves tú)<input required value={f.direccion} onChange={set('direccion')} autoComplete="street-address" className={input} style={style} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">Barrio y ciudad (lo que verán los compradores)<input value={f.zona} onChange={set('zona')} placeholder="Ruzafa, Valencia" className={input} style={style} /></label>
        <label className="block text-sm font-medium">Tipo<select value={f.tipo} onChange={set('tipo')} className={input} style={style}><option value="piso">Piso</option><option value="atico">Ático</option><option value="casa">Casa o chalet</option></select></label>
        <label className="block text-sm font-medium">Precio que quieres pedir (€)<input type="number" inputMode="numeric" min={0} value={f.precio} onChange={set('precio')} className={input} style={style} /></label>
        <label className="block text-sm font-medium">Metros<input type="number" inputMode="numeric" min={0} value={f.metros} onChange={set('metros')} className={input} style={style} /></label>
        <label className="block text-sm font-medium">Habitaciones<input type="number" inputMode="numeric" min={0} value={f.habitaciones} onChange={set('habitaciones')} className={input} style={style} /></label>
        <label className="block text-sm font-medium">Baños<input type="number" inputMode="numeric" min={0} value={f.banos} onChange={set('banos')} className={input} style={style} /></label>
      </div>
      <button disabled={readOnly || busy || !f.direccion.trim()} className="min-h-12 w-full rounded-full text-sm font-semibold disabled:opacity-50" style={{ background: 'var(--crm-primary)', color: 'var(--crm-primary-text)' }}>Empezar mi venta</button>
    </form>
    <SavingsCard key={f.precio} price={Number(f.precio) || 300000} />
  </div>;
}
