import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarDays, Compass, Home, MessagesSquare, Users } from 'lucide-react';
import type { AppRecord, Blueprint, RecordData } from '@shared/blueprint/types';
import { useI18n } from '@/i18n';
import { LogoMark } from '@/components/brand/Logo';
import { RuntimeContext } from '@/components/crm/runtimeContext';
import type { RuntimeActions } from '@/components/crm/runtimeContext';
import { themeVars, makeTitleLookup } from '@/components/crm/theme';
import { PropertyHub } from '@/components/crm/PropertyHub';
import type { HubTab } from '@/components/crm/PropertyCard';
import { RecordDialog } from '@/components/crm/RecordDialog';
import { RecordPanel } from '@/components/crm/RecordPanel';
import type { Tool } from '@/components/crm/Workspace';
import { SaleView } from './SaleView';
import type { SellerTarget } from './SaleView';
import { NewHomeForm } from './NewHomeForm';

// Particular mode: the whole app turns around one home. «Mi venta» tells the
// owner where the sale is and what comes next; the other tabs are the same
// property workspace agencies use (buyers, chats, viewings, tour), without
// the agency tools. Agency mode keeps Workspace as it is.
type Tab = 'venta' | HubTab;
const TABS: { key: Tab; label: string; icon: typeof Home }[] = [
  { key: 'venta', label: 'Mi venta', icon: Home },
  { key: 'leads', label: 'Interesados', icon: Users },
  { key: 'conversations', label: 'Mensajes', icon: MessagesSquare },
  { key: 'viewings', label: 'Visitas', icon: CalendarDays },
  { key: 'tour', label: 'Tour', icon: Compass },
];
const TARGET: Record<SellerTarget, Tab | 'edit'> = { tour: 'tour', leads: 'leads', viewings: 'viewings', edit: 'edit' };

export function SellerWorkspace({ blueprint, records, onCreate, onUpdate, onDelete, banner, now = new Date(), className = '', appId, readOnly = false, tools }: {
  blueprint: Blueprint; records: AppRecord[]; onCreate: (entity: string, data: RecordData) => Promise<AppRecord | void> | AppRecord | void;
  onUpdate: (id: string, data: RecordData) => void; onDelete: (id: string) => void; banner?: ReactNode; now?: Date; className?: string; appId?: string; readOnly?: boolean; tools?: Tool[];
}) {
  const { language, setLanguage } = useI18n();
  // Particular mode is for owners in Spain: Spanish and euros.
  useEffect(() => { if (language !== 'es') setLanguage('es'); }, [language, setLanguage]);
  const homes = records.filter((r) => r.entity === 'inmueble' && r.data.crm_archived !== true);
  // Their own home; agency sample flats never stand in for it (only the seller demo's sample, which carries sale steps).
  const home = homes.find((r) => !r.is_sample) ?? homes.find((r) => r.data.venta_pasos !== undefined);
  const [tab, setTab] = useState<Tab>('venta');
  const [openId, setOpenId] = useState<string | null>(null);
  const titleOf = useMemo(() => makeTitleLookup(blueprint.entities, records), [blueprint.entities, records]);
  const open = records.find((r) => r.id === openId) ?? null;
  const update = (id: string, patch: RecordData) => { if (!readOnly) onUpdate(id, patch); };
  const actions = useMemo<RuntimeActions>(() => ({ canEdit: !readOnly, canDelete: !readOnly, createQuietly: (entity, data) => onCreate(entity, data) }), [readOnly, onCreate]);
  const go = (t: SellerTarget) => { const to = TARGET[t]; if (to === 'edit') setOpenId(home?.id ?? null); else setTab(to); };

  return <RuntimeContext.Provider value={actions}>
    <div className={`flex h-full min-h-0 flex-col overflow-hidden ${className}`} style={themeVars('light')} data-app="statehubs" data-mode="particular">
      {banner}
      <header className="flex items-center gap-3 border-b px-4 py-2.5 md:px-6" style={{ borderColor: 'var(--crm-border)', background: 'var(--crm-surface)', color: 'var(--crm-text)' }}>
        <LogoMark size={30} tile="light" />
        <span className="hidden font-semibold sm:inline">StateHubs</span>
        {home && <nav aria-label="Secciones" className="sh-scroll-x ml-2 hidden flex-1 gap-1 md:flex">
          {TABS.map(({ key, label, icon: Icon }) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition"
            style={tab === key ? { background: 'var(--crm-primary)', color: 'var(--crm-primary-text)' } : { color: 'var(--crm-muted)' }}><Icon className="h-4 w-4" aria-hidden="true" />{label}</button>)}
        </nav>}
        <div className="ml-auto flex items-center gap-1">{tools?.map(({ key, label, icon: Icon, onClick }) => <button key={key} type="button" onClick={onClick} aria-label={label} title={label} className="grid h-10 w-10 place-items-center rounded-full hover:bg-[var(--crm-soft)]"><Icon className="h-4 w-4" /></button>)}</div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto" style={{ background: 'var(--crm-bg)', color: 'var(--crm-text)' }}>
        {!home ? <div className="px-4 py-8 md:px-6"><NewHomeForm readOnly={readOnly} onCreate={(data) => onCreate('inmueble', data)} /></div>
          : tab === 'venta' ? <div className="px-4 py-6 md:px-6"><SaleView property={home} records={records} now={now} readOnly={readOnly} onUpdate={update} onGo={go} /></div>
          : <PropertyHub key={`${home.id}:${tab}`} seller property={home} records={records} blueprint={blueprint} appId={appId} readOnly={readOnly} initialTab={tab as HubTab}
              titleOf={titleOf} onClose={() => setTab('venta')} onOpenRecord={setOpenId} onCreate={(entity, data) => void onCreate(entity, data as RecordData)} onUpdate={update}
              onMatcher={() => undefined} onOpenConversation={setOpenId} />}
      </main>
      {home && <nav aria-label="Secciones" className="grid grid-cols-5 border-t md:hidden" style={{ borderColor: 'var(--crm-border)', background: 'var(--crm-surface)' }}>
        {TABS.map(({ key, label, icon: Icon }) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium" style={{ color: tab === key ? 'var(--crm-primary)' : 'var(--crm-muted)' }}><Icon className="h-5 w-5" aria-hidden="true" />{label}</button>)}
      </nav>}
      {open && <RecordDialog title={titleOf(open.id) ?? 'Ficha'} onClose={() => setOpenId(null)}>
        <RecordPanel key={open.id} blueprint={blueprint} appId={appId} record={open} records={records} titleOf={titleOf} onOpen={setOpenId}
          onUpdate={update} onDelete={(id) => { onDelete(id); setOpenId(null); }} onClose={() => setOpenId(null)} />
      </RecordDialog>}
    </div>
  </RuntimeContext.Provider>;
}
