import { CalendarDays, Clock, Eye, MessageCircleQuestion, UserCheck } from 'lucide-react';
import type { OwnerReport } from '@shared/blueprint/tour';
import type { TourText } from '@/i18n/tour';

// The weekly report: the same view for the owner portal and the agency tab.
export function OwnerReportView({ report, viewings, text, language, tone = 'light' }: {
  report: OwnerReport; viewings: string[]; text: TourText; language: 'en' | 'es'; tone?: 'light' | 'crm';
}) {
  const locale = language === 'es' ? 'es-ES' : 'en-GB';
  const change = report.previousVisitors ? Math.round(((report.visitors - report.previousVisitors) / report.previousVisitors) * 100) : null;
  const card = tone === 'crm' ? { background: 'var(--crm-surface)', borderColor: 'var(--crm-border)' } : undefined;
  const muted = tone === 'crm' ? { color: 'var(--crm-muted)' } : undefined;
  const cls = tone === 'crm' ? 'rounded-2xl border p-4' : 'rounded-2xl border border-neutral-200 bg-white p-4';
  const mut = tone === 'crm' ? '' : 'text-neutral-500';
  const kpis = [
    { icon: Eye, value: String(report.visitors), label: text.visitors, sub: change === null ? '' : text.vsLastWeek(change) },
    { icon: Clock, value: text.minutes(report.avgSeconds), label: text.avgTime },
    { icon: MessageCircleQuestion, value: String(report.questions), label: text.questions },
    { icon: UserCheck, value: String(report.qualified), label: text.qualifiedLeads },
    { icon: CalendarDays, value: String(report.bookings), label: text.viewingsBooked },
  ];
  const top = report.rooms.filter((r) => r.share > 0).slice(0, 2);
  const reading = [
    top.length ? `${top.map((r) => r.name).join(' + ')}: ${Math.round(top.reduce((a, r) => a + r.share, 0) * 100)} %` : '',
    report.topQuestions[0] ? `${text.topQuestions}: ${text.topic[report.topQuestions[0].topic].toLowerCase()}` : '',
  ].filter(Boolean).join(' · ');
  const maxQ = Math.max(1, ...report.topQuestions.map((q) => q.count));
  const date = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso));
  const when = (s: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(s.replace(' ', 'T')));

  return <div className="space-y-4">
    <p className={`text-xs font-semibold uppercase tracking-wider ${mut}`} style={muted}>{text.weekOf(date(report.from), date(report.to))}</p>
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{kpis.map(({ icon: Icon, value, label, sub }) => <li key={label} className={cls} style={card}>
      <Icon className={`h-4 w-4 ${mut}`} style={muted} aria-hidden="true" />
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className={`text-xs ${mut}`} style={muted}>{label}</p>
      {sub && <p className={`mt-1 text-[11px] font-semibold ${change !== null && change > 0 ? 'text-emerald-700' : change !== null && change < 0 ? 'text-red-700' : mut}`}>{sub}</p>}
    </li>)}</ul>
    {reading && <p className={`${cls} text-sm`} style={card}><span className="font-semibold">{text.insight}: </span>{reading}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={cls} style={card}>
        <h3 className="text-sm font-semibold">{text.attention}</h3>
        <ul className="mt-3 space-y-2.5">{report.rooms.map((r) => <li key={r.id}>
          <div className="flex justify-between text-sm"><span>{r.name}</span><span className="tabular-nums">{Math.round(r.share * 100)} %</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/5"><div className="h-full rounded-full bg-gradient-to-r from-[#e8475f] to-[#b41636]" style={{ width: `${Math.max(2, r.share * 100)}%` }} /></div>
        </li>)}</ul>
      </section>
      <section className={cls} style={card}>
        <h3 className="text-sm font-semibold">{text.topQuestions}</h3>
        {!report.topQuestions.length ? <p className={`mt-3 text-sm ${mut}`} style={muted}>{text.noQuestions}</p>
          : <ul className="mt-3 space-y-2.5">{report.topQuestions.map((q) => <li key={q.topic}>
            <div className="flex justify-between text-sm"><span>{text.topic[q.topic]}</span><span className="tabular-nums">{q.count}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/5"><div className="h-full rounded-full bg-neutral-800" style={{ width: `${(q.count / maxQ) * 100}%` }} /></div>
          </li>)}</ul>}
      </section>
    </div>
    <section className={cls} style={card}>
      <h3 className="text-sm font-semibold">{text.nextViewings}</h3>
      {!viewings.length ? <p className={`mt-2 text-sm ${mut}`} style={muted}>{text.noViewings}</p>
        : <ul className="mt-2 divide-y divide-black/5">{viewings.map((v) => <li key={v} className="flex items-center gap-2 py-2 text-sm first-letter:uppercase"><CalendarDays className={`h-4 w-4 shrink-0 ${mut}`} style={muted} aria-hidden="true" /><span className="first-letter:uppercase">{when(v)}</span></li>)}</ul>}
    </section>
  </div>;
}
