import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, FileCheck2, Handshake, Users } from 'lucide-react';
import { composeSeller, PLANS } from '@shared/blueprint/seller';
import { LogoMark } from '@/components/brand/Logo';
import { SavingsCard } from '@/components/seller/SavingsCard';
import { useAuth } from '@/lib/useAuth';
import { crmApi } from '@/lib/crm/api';
import { localCrmApi } from '@/lib/crm/localApi';

const eur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const GAPS = [
  { icon: Users, title: 'Compradores', text: 'Tu anuncio listo para los portales, un tour virtual con asistente que responde a cualquier hora, y todos los interesados y visitas en un solo sitio.' },
  { icon: Handshake, title: 'Precio y ofertas', text: 'Un precio realista desde el principio, las ofertas por escrito y comparadas, y plantillas para responder sin miedo.' },
  { icon: FileCheck2, title: 'Papeles hasta la notaría', text: 'Qué pedir y cuándo: nota simple, certificado energético, IBI, arras y notaría, paso a paso.' },
];

/** Public page for owners: «Vende tu casa tú mismo, con todo organizado, y quédate tú con la comisión». */
export default function Seller() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { document.title = 'Vende tu casa sin agencia · StateHubs'; document.documentElement.lang = 'es'; }, []);
  const start = async () => {
    setBusy(true); setError('');
    try {
      const api = user ? crmApi : localCrmApi;
      const app = await api.createApp(user?.id ?? '');
      const { proposal } = await api.propose(app.id, composeSeller('Mi venta'));
      await api.apply(proposal.id);
      navigate(`/app/${app.id}`);
    } catch (e) { setError((e as Error).message || 'No se pudo empezar. Inténtalo otra vez.'); setBusy(false); }
  };

  return <main className="min-h-screen bg-[#f7f6f2] text-neutral-900">
    <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-5">
      <LogoMark size={32} tile="light" /><span className="font-semibold">StateHubs</span>
      <Link to="/vender/demo" className="ml-auto rounded-full px-4 py-2 text-sm font-semibold hover:bg-white">Ver la demo</Link>
    </header>
    <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 lg:grid-cols-[1.1fr_1fr] lg:pt-12">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-emerald-700">Para particulares que venden su casa</p>
        <h1 className="mt-3 font-serif text-4xl leading-[1.05] md:text-6xl">Vende tu casa tú mismo, con todo organizado, y quédate tú con la comisión.</h1>
        <p className="mt-5 max-w-xl text-lg text-neutral-600">Una agencia se queda entre el 3 y el 7 % más IVA. Con StateHubs pagas una tarifa fija, cerrada desde el primer día, y te guiamos paso a paso hasta la notaría.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" onClick={() => void start()} disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-emerald-700 px-6 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60">{busy ? 'Preparando…' : 'Empieza con tu casa'}<ArrowRight className="h-4 w-4" /></button>
          <Link to="/vender/demo" className="inline-flex min-h-12 items-center rounded-full border border-neutral-300 bg-white px-6 text-sm font-semibold hover:border-neutral-500">Ver cómo funciona</Link>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {!user && <p className="mt-3 text-xs text-neutral-500">Sin cuenta, tus datos se guardan en este navegador. Puedes crear la cuenta después.</p>}
      </div>
      <SavingsCard price={300000} editablePrice tone="public" />
    </section>

    <section className="border-y border-neutral-200 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-14">
        <h2 className="font-serif text-3xl md:text-4xl">Lo que hace una agencia, hecho por ti con ayuda</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">{GAPS.map(({ icon: Icon, title, text }) => <li key={title} className="rounded-3xl border border-neutral-200 p-6">
          <Icon className="h-7 w-7 text-emerald-700" aria-hidden="true" /><h3 className="mt-4 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm text-neutral-600">{text}</p></li>)}</ul>
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-5 py-14">
      <h2 className="font-serif text-3xl md:text-4xl">Una tarifa fija. Sin porcentajes.</h2>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">{PLANS.map((p, i) => <li key={p.key} className={`rounded-3xl border p-6 ${i ? 'border-emerald-700 bg-emerald-50/60' : 'border-neutral-200 bg-white'}`}>
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">{p.name}</p>
        <p className="mt-2 text-4xl font-semibold tabular-nums">{eur(p.fee)}</p><p className="mt-1 text-sm text-neutral-600">{p.pitch}</p>
        <ul className="mt-5 space-y-2 text-sm">{p.includes.map((x) => <li key={x} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />{x}</li>)}</ul>
      </li>)}</ul>
      <p className="mt-6 text-sm text-neutral-500">No prometemos que tu casa se venda. Prometemos que no pagas comisión, que lo tendrás todo organizado y que sabrás siempre cuál es el siguiente paso.</p>
    </section>
  </main>;
}
