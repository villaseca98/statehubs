import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Home } from 'lucide-react';
import { composeSeller } from '@shared/blueprint/seller';
import type { AppRecord, RecordData } from '@shared/blueprint/types';
import { Workspace } from '@/components/crm/Workspace';
import { sellerSamples } from '@/lib/seller/samples';

/** Demo of particular mode: a flat in Valencia half-way through its sale. Everything stays in memory. */
export default function SellerDemo() {
  const blueprint = useMemo(() => composeSeller('Mi venta (demo)'), []);
  const [records, setRecords] = useState<AppRecord[]>(sellerSamples);
  useEffect(() => { document.title = 'Demo · Vende tu casa sin agencia · StateHubs'; }, []);
  const create = (entity: string, data: RecordData) => { const r: AppRecord = { id: crypto.randomUUID(), entity, data }; setRecords((rs) => [...rs, r]); return r; };
  const update = (id: string, data: RecordData) => setRecords((rs) => rs.map((r) => (r.id === id ? { ...r, data: { ...r.data, ...data } } : r)));
  const remove = (id: string) => setRecords((rs) => rs.filter((r) => r.id !== id));
  const bar = <div className="flex items-center gap-2 bg-neutral-900 px-4 py-2 text-sm text-white/80 md:px-6">
    <span className="font-medium text-white">Demo</span><span className="hidden min-w-0 flex-1 truncate sm:inline">Un ático en venta, a mitad de camino. Datos de ejemplo; nada se guarda.</span>
    <Link to="/vender" className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 font-medium text-white">Vende la tuya <ArrowRight className="h-4 w-4" /></Link>
  </div>;
  return <div className="h-[100dvh]"><Workspace blueprint={blueprint} records={records} banner={bar} className="h-full" onCreate={create} onUpdate={update} onDelete={remove}
    tools={[{ key: 'inicio', label: 'Volver a la portada', icon: Home, onClick: () => { window.location.href = '/vender'; } }]} /></div>;
}
