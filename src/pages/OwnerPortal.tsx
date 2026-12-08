import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useTourText } from '@/i18n/tour';
import { LanguageSelector } from '@/components/brand/LanguageSelector';
import { OwnerReportView } from '@/components/tour/OwnerReportView';
import { ownerView } from '@/lib/tour/tourApi';
import type { OwnerView } from '@/lib/tour/tourApi';

/** The owner's private page: /p/<ownerToken>. Only numbers, never buyer names or phones. */
export default function OwnerPortal() {
  const { token = '' } = useParams();
  const { language } = useI18n();
  const text = useTourText();
  const [data, setData] = useState<OwnerView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    ownerView(token).then((d) => { if (live) { setData(d); document.title = `${d.title} · ${text.ownerTitle}`; } }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-6 text-center"><h1 className="font-serif text-4xl">{text.notFound}</h1><p className="mt-3 max-w-md text-neutral-600">{text.notFoundHelp}</p></main>;
  if (!data) return <main className="grid min-h-screen place-items-center bg-neutral-50"><span className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-200 border-t-neutral-800 motion-reduce:animate-none" aria-label={text.loadingRoom} /></main>;

  return <main className="min-h-screen bg-neutral-50 text-neutral-900">
    {data.demo && <p className="flex items-center justify-center gap-2 bg-amber-50 px-5 py-2.5 text-xs text-amber-900"><Info className="h-3.5 w-3.5" aria-hidden="true" />{text.demoBanner}</p>}
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-12">
      <div className="flex items-start justify-between gap-4">
        <div><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#b41636]">{text.ownerTitle}</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight md:text-4xl">{data.title}</h1><p className="mt-2 text-neutral-600">{text.ownerIntro}</p></div>
        <LanguageSelector />
      </div>
      <div className="mt-8"><OwnerReportView report={data.report} viewings={data.viewings} text={text} language={language} /></div>
      <p className="mt-8 text-center text-sm text-neutral-500">{text.ownerFooter}</p>
    </div>
  </main>;
}
