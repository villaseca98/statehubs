import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, DoorOpen, ExternalLink, Eye, Flag, ImagePlus, Images, Map as MapIcon, Pencil, Plus, Trash2, Wand2, X } from 'lucide-react';
import type { AppRecord, RecordData } from '@shared/blueprint/types';
import { MAX_ROOMS, neighbours, ownerReport, parseTour, publish, TOUR_KEY, tourReady } from '@shared/blueprint/tour';
import type { OwnerReport, PropertyTour, TourEvent, TourRect, TourRoom } from '@shared/blueprint/tour';
import { useI18n } from '@/i18n';
import { useTourText } from '@/i18n/tour';
import { hasServer, supabase } from '@/lib/supabase';
import { isLocalApp } from '@/lib/crm/localApi';
import { parseAssets, signedPropertyUrl, uploadPropertyAsset } from '@/lib/crm/propertyMedia';
import { DEMO_ROOMS, demoOwner } from '@/lib/tour/tourApi';
import { sampleImage } from '@/lib/tour/samplePanorama';
import { PlanMap } from './PlanMap';
import { TourPlayer } from './TourPlayer';
import { OwnerReportView } from './OwnerReportView';

const border = { borderColor: 'var(--crm-border)' };
const surface = { ...border, background: 'var(--crm-surface)' };
const ghost = 'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition hover:bg-[var(--crm-soft)] disabled:opacity-40';
const primary = { background: 'var(--crm-primary)', color: 'var(--crm-primary-text)' };
const input = 'mt-1 block min-h-11 w-full rounded-xl border px-3 text-sm';

/** Signs private property images for the editor preview (short-lived URLs, re-signed when the list changes). */
function useSigned(paths: string[]) {
  const [map, setMap] = useState<Record<string, string>>({});
  const key = paths.filter((p) => !p.startsWith('sample:')).sort().join('|');
  useEffect(() => {
    let live = true;
    const todo = key ? key.split('|').filter((p) => !map[p]) : [];
    if (!todo.length || !hasServer) return;
    Promise.all(todo.map((p) => signedPropertyUrl(p).then((u) => [p, u] as const, () => [p, ''] as const)))
      .then((pairs) => { if (live) setMap((m) => ({ ...m, ...Object.fromEntries(pairs) })); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (ref?: string) => !ref ? '' : ref.startsWith('sample:') ? sampleImage(ref) : map[ref] ?? '';
}

const slug = (name: string, taken: Set<string>) => {
  const base = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'estancia';
  let id = base, n = 2;
  while (taken.has(id)) id = `${base}-${n++}`;
  return id;
};

/** The property's virtual tour inside the CRM: design it, publish it, share it and read what buyers did. */
export function PropertyTourTab({ property, records, appId, readOnly, onUpdate }: {
  property: AppRecord; records: AppRecord[]; appId?: string; readOnly: boolean; onUpdate?: (id: string, patch: RecordData) => void;
}) {
  const text = useTourText(); const { language } = useI18n();
  const saved = useMemo(() => parseTour(property.data[TOUR_KEY]), [property.data]);
  const [draft, setDraft] = useState<PropertyTour>(saved);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string>(saved.rooms[0]?.id ?? '');
  const [placing, setPlacing] = useState<string>('');
  const [mode, setMode] = useState<'edit' | 'preview'>(saved.rooms.length ? 'preview' : 'edit');
  const [notice, setNotice] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [previewRoom, setPreviewRoom] = useState(0);
  const fileRoom = useRef<HTMLInputElement>(null); const filePlan = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!dirty) setDraft(saved); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const online = hasServer && !!appId && !isLocalApp(appId);
  const canEdit = !readOnly && !!onUpdate;
  const gallery = parseAssets(property.data.statehubs_media).filter((a) => a.kind === 'image');
  const resolve = useSigned([draft.plan, ...draft.rooms.map((r) => r.image), ...gallery.map((g) => g.path)].filter((p): p is string => !!p));
  const room = draft.rooms.find((r) => r.id === selected);
  const change = (next: PropertyTour) => { setDraft(next); setDirty(true); setNotice(''); };
  const patchRoom = (id: string, patch: Partial<TourRoom>) => change({ ...draft, rooms: draft.rooms.map((r) => r.id === id ? { ...r, ...patch } : r) });
  const save = (next = draft) => {
    if (!canEdit) return;
    onUpdate!(property.id, { [TOUR_KEY]: next as unknown as RecordData[string] });
    setDraft(next); setDirty(false); setNotice(text.saved);
  };
  const addRoom = (rect: TourRect) => {
    if (draft.rooms.length >= MAX_ROOMS) return;
    const name = `${language === 'es' ? 'Estancia' : 'Room'} ${draft.rooms.length + 1}`;
    const id = slug(name, new Set(draft.rooms.map((r) => r.id)));
    change({ ...draft, rooms: [...draft.rooms, { id, name, kind: 'pano', rect, doors: [] }], start: draft.start ?? id });
    setSelected(id);
  };
  const removeRoom = (id: string) => {
    const rooms = draft.rooms.filter((r) => r.id !== id).map((r) => ({ ...r, doors: r.doors.filter((d) => d.to !== id) }));
    change({ ...draft, rooms, start: draft.start === id ? rooms[0]?.id : draft.start });
    setSelected(rooms[0]?.id ?? '');
  };
  const fillSample = () => { change({ ...draft, rooms: DEMO_ROOMS.map((r) => ({ ...r, doors: [...r.doors] })), start: 'salon', agentName: draft.agentName ?? 'Lucía' }); setSelected('salon'); };
  const upload = async (file: File | undefined, target: 'plan' | string) => {
    if (!file || !online || !appId) return;
    setBusy(true); setError('');
    try {
      const asset = await uploadPropertyAsset(appId, property.id, file, 'image');
      // Keep the image in the property's media too, so the gallery and storage clean-up know it.
      const media = [...parseAssets(property.data.statehubs_media), asset];
      const next = target === 'plan' ? { ...draft, plan: asset.path } : { ...draft, rooms: draft.rooms.map((r) => r.id === target ? { ...r, image: asset.path } : r) };
      onUpdate?.(property.id, { statehubs_media: media as unknown as RecordData[string], [TOUR_KEY]: next as unknown as RecordData[string] });
      setDraft(next); setDirty(false);
    } catch { setError(text.uploadError); } finally { setBusy(false); }
  };
  const togglePublish = () => {
    if (!tourReady(draft)) { setError(text.needImage); return; }
    save(publish(draft, !draft.published));
  };
  const link = (kind: 'v' | 'p') => { const t = kind === 'v' ? draft.token : draft.ownerToken; return t ? `${window.location.origin}/${kind}/${t}` : ''; };
  const copy = async (kind: 'v' | 'p') => { try { await navigator.clipboard.writeText(link(kind)); setCopied(kind); window.setTimeout(() => setCopied(''), 1600); } catch { /* clipboard blocked */ } };
  const pick = (yaw: number, pitch: number) => {
    if (!room || !placing) return;
    patchRoom(room.id, { doors: [...room.doors.filter((d) => d.to !== placing), { to: placing, yaw, pitch }] });
    setPlacing('');
  };

  return <div className="space-y-6">
    {/* Status and sharing */}
    <section className="rounded-[22px] border p-4 md:p-5" style={surface}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[.16em]" style={{ color: 'var(--crm-primary)' }}>{text.editorTitle}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={draft.published ? { background: '#dcfce7', color: '#166534' } : { background: 'var(--crm-soft)' }}>{draft.published ? text.published : text.draft}</span>
            <span style={{ color: 'var(--crm-muted)' }}>{text.rooms360(draft.rooms.length)}</span>
            {dirty && <span className="text-xs font-semibold text-amber-700">{text.unsaved}</span>}
          </p>
        </div>
        <div role="group" className="flex rounded-full border p-1" style={border}>
          {(['preview', 'edit'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setPlacing(''); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium" style={mode === m ? primary : { color: 'var(--crm-muted)' }}>{m === 'preview' ? <Eye className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}{m === 'preview' ? text.preview : text.edit}</button>)}
        </div>
        {canEdit && dirty && <button type="button" onClick={() => save()} className="min-h-11 rounded-full px-5 text-sm font-semibold" style={primary}>{text.save}</button>}
        {canEdit && online && <button type="button" onClick={togglePublish} className={ghost} style={border}><Flag className="h-4 w-4" />{draft.published ? text.unpublish : text.publish}</button>}
      </div>
      {draft.published && online && <div className="mt-4 grid gap-2 md:grid-cols-2">
        {(['v', 'p'] as const).map((k) => <div key={k} className="flex min-w-0 items-center gap-2 rounded-2xl border px-3 py-2" style={border}>
          <span className="min-w-0 flex-1"><span className="block text-xs" style={{ color: 'var(--crm-muted)' }}>{k === 'v' ? text.buyerLink : text.ownerLink}</span><span className="block truncate text-sm font-medium">{link(k)}</span></span>
          <button type="button" onClick={() => void copy(k)} aria-label={text.copy} title={text.copy} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-[var(--crm-soft)]">{copied === k ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}</button>
          <a href={link(k)} target="_blank" rel="noreferrer" aria-label={text.open} title={text.open} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-[var(--crm-soft)]"><ExternalLink className="h-4 w-4" /></a>
        </div>)}
      </div>}
      {!online && <p className="mt-3 rounded-xl px-3 py-2 text-xs" style={{ background: 'var(--crm-soft)' }}>{text.serverOnly} <a className="font-semibold underline" href="/v/demo" target="_blank" rel="noreferrer">/v/demo</a></p>}
      {readOnly && <p className="mt-3 text-xs" style={{ color: 'var(--crm-muted)' }}>{text.readOnly}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </section>

    {mode === 'preview' && (draft.rooms.length
      ? <TourPlayer key={previewRoom} rooms={draft.rooms} start={draft.start} plan={draft.plan} resolve={resolve} text={text} compact className="aspect-[4/3] w-full rounded-[22px] md:aspect-[16/9]" />
      : <div className="grid place-items-center gap-3 rounded-[22px] border p-8 text-center" style={surface}>
        <MapIcon className="h-8 w-8" style={{ color: 'var(--crm-primary)' }} aria-hidden="true" />
        <p className="max-w-md text-sm">{text.editorHelp}</p>
        {canEdit && <div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={() => setMode('edit')} className="min-h-11 rounded-full px-5 text-sm font-semibold" style={primary}>{text.edit}</button><button type="button" onClick={() => { fillSample(); setMode('preview'); setPreviewRoom((n) => n + 1); }} className={ghost} style={border}><Wand2 className="h-4 w-4" />{text.sampleRooms}</button></div>}
        <p className="text-xs" style={{ color: 'var(--crm-muted)' }}>{text.tips}</p>
      </div>)}

    {mode === 'edit' && <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="space-y-3 rounded-[22px] border p-4" style={surface}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex-1 text-sm font-semibold">{text.plan}</h3>
          {canEdit && online && <button type="button" disabled={busy} onClick={() => filePlan.current?.click()} className={ghost} style={border}><ImagePlus className="h-4 w-4" />{draft.plan ? text.changePlan : text.uploadPlan}</button>}
          {canEdit && !draft.rooms.length && <button type="button" onClick={fillSample} className={ghost} style={border}><Wand2 className="h-4 w-4" />{text.sampleRooms}</button>}
          <input ref={filePlan} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void upload(e.target.files?.[0], 'plan'); e.target.value = ''; }} />
        </div>
        <p className="text-xs" style={{ color: 'var(--crm-muted)' }}>{draft.plan ? text.drawHint : `${text.noPlan} ${text.drawHint}`}</p>
        <div className="overflow-hidden rounded-xl border p-2" style={{ ...border, background: 'var(--crm-bg)' }}>
          <PlanMap rooms={draft.rooms} current={selected} onRoom={(id) => { setSelected(id); setPlacing(''); }} plan={resolve(draft.plan) || undefined} onDraw={canEdit ? addRoom : undefined} label={text.plan} />
        </div>
        <div className="flex flex-wrap gap-1.5">{draft.rooms.map((r) => <button key={r.id} type="button" aria-pressed={r.id === selected} onClick={() => { setSelected(r.id); setPlacing(''); }} className="min-h-9 rounded-full border px-3 text-xs font-medium" style={r.id === selected ? { ...primary, borderColor: 'transparent' } : border}>{r.name}{r.image ? '' : ' ·'}</button>)}
          {canEdit && draft.rooms.length < MAX_ROOMS && <button type="button" onClick={() => addRoom({ x: 0.35, y: 0.35, w: 0.3, h: 0.3 })} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed px-3 text-xs font-medium" style={border}><Plus className="h-3.5 w-3.5" />{text.addRoom}</button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">{text.agentName}<input disabled={!canEdit} value={draft.agentName ?? ''} placeholder="Lucía" maxLength={30} onChange={(e) => change({ ...draft, agentName: e.target.value })} className={input} style={{ ...border, background: 'var(--crm-bg)' }} /></label>
          <label className="block text-sm font-medium">{text.welcomeMsg}<input disabled={!canEdit} value={draft.welcome ?? ''} maxLength={280} onChange={(e) => change({ ...draft, welcome: e.target.value })} className={input} style={{ ...border, background: 'var(--crm-bg)' }} /></label>
        </div>
      </section>

      {room ? <section className="space-y-3 rounded-[22px] border p-4" style={surface}>
        <div className="flex items-center gap-2">
          <input disabled={!canEdit} aria-label={text.roomName} value={room.name} maxLength={60} onChange={(e) => patchRoom(room.id, { name: e.target.value })} className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-base font-semibold" style={{ ...border, background: 'var(--crm-bg)' }} />
          {canEdit && <button type="button" onClick={() => removeRoom(room.id)} aria-label={text.deleteRoom} title={text.deleteRoom} className="grid h-11 w-11 place-items-center rounded-full text-red-700 hover:bg-[var(--crm-soft)]"><Trash2 className="h-4 w-4" /></button>}
        </div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-neutral-900">
          <TourPlayer key={`${room.id}:${room.image ?? ''}`} rooms={draft.rooms} start={room.id} resolve={resolve} text={text} compact onRoom={(id) => { if (id !== room.id) { setSelected(id); setPlacing(''); } }} onPick={placing ? pick : undefined} className="h-full w-full" />
          {placing && <p className="absolute inset-x-3 bottom-16 z-40 rounded-xl bg-black/70 px-3 py-2 text-center text-sm text-white backdrop-blur">{text.clickToPlace}</p>}
        </div>
        {canEdit && <div className="flex flex-wrap gap-2">
          <div role="group" className="flex rounded-full border p-1" style={border}>{(['pano', 'photo'] as const).map((k) => <button key={k} type="button" aria-pressed={room.kind === k} onClick={() => patchRoom(room.id, { kind: k })} className="min-h-9 rounded-full px-3 text-xs font-medium" style={room.kind === k ? primary : { color: 'var(--crm-muted)' }}>{k === 'pano' ? text.photo360 : text.normalPhoto}</button>)}</div>
          {online && <button type="button" disabled={busy} onClick={() => fileRoom.current?.click()} className={ghost} style={border}><ImagePlus className="h-4 w-4" />{text.uploadImage}</button>}
          <input ref={fileRoom} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void upload(e.target.files?.[0], room.id); e.target.value = ''; }} />
          {gallery.length > 0 && <label className="inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm" style={border}><Images className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{text.chooseFromGallery}</span>
            <select value={gallery.some((g) => g.path === room.image) ? room.image : ''} onChange={(e) => e.target.value && patchRoom(room.id, { image: e.target.value })} className="bg-transparent text-sm outline-none"><option value="">{text.chooseFromGallery}</option>{gallery.map((g) => <option key={g.path} value={g.path}>{g.name}</option>)}</select></label>}
          <button type="button" aria-pressed={draft.start === room.id} onClick={() => change({ ...draft, start: room.id })} className={ghost} style={draft.start === room.id ? { ...border, background: 'var(--crm-soft)' } : border}><Flag className="h-4 w-4" />{text.startHere}</button>
        </div>}
        <label className="block text-sm font-medium">{text.roomNote}<input disabled={!canEdit} value={room.note ?? ''} maxLength={160} onChange={(e) => patchRoom(room.id, { note: e.target.value })} className={input} style={{ ...border, background: 'var(--crm-bg)' }} /></label>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--crm-muted)' }}>{text.placeDoors}</h4>
          <ul className="mt-2 space-y-1.5">{[...new Set([...room.doors.map((d) => d.to), ...neighbours(draft, room.id), ...draft.rooms.filter((r) => r.id !== room.id).map((r) => r.id)])].slice(0, 12).map((to) => {
            const d = room.doors.find((x) => x.to === to); const other = draft.rooms.find((r) => r.id === to);
            if (!other) return null;
            return <li key={to} className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm" style={border}>
              <DoorOpen className="h-4 w-4 shrink-0" style={{ color: d ? 'var(--crm-primary)' : 'var(--crm-muted)' }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{other.name}{d && <span className="ml-2 text-xs tabular-nums" style={{ color: 'var(--crm-muted)' }}>{d.yaw}°</span>}</span>
              {canEdit && (placing === to ? <button type="button" onClick={() => setPlacing('')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--crm-soft)]" aria-label={text.stop}><X className="h-4 w-4" /></button>
                : <button type="button" disabled={room.kind === 'photo' || !room.image} onClick={() => setPlacing(to)} className="min-h-9 rounded-full px-3 text-xs font-medium hover:bg-[var(--crm-soft)] disabled:opacity-40">{text.placeDoor(other.name)}</button>)}
              {canEdit && d && <button type="button" onClick={() => patchRoom(room.id, { doors: room.doors.filter((x) => x.to !== to) })} aria-label={text.removeDoor} title={text.removeDoor} className="grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--crm-soft)]"><Trash2 className="h-3.5 w-3.5" /></button>}
            </li>;
          })}</ul>
        </div>
      </section> : <section className="grid place-items-center rounded-[22px] border p-8 text-center text-sm" style={surface}><p className="max-w-sm">{text.editorHelp}</p></section>}
    </div>}

    <TourInsights property={property} records={records} rooms={draft.rooms} online={online} />
  </div>;
}

/** What buyers did in the tour this week, from crm_tour_events (RLS: only this agency). Sample properties show the sample report. */
function TourInsights({ property, records, rooms, online }: { property: AppRecord; records: AppRecord[]; rooms: TourRoom[]; online: boolean }) {
  const text = useTourText(); const { language } = useI18n();
  const [report, setReport] = useState<OwnerReport | null>(null);
  const sample = property.is_sample === true;
  useEffect(() => {
    let live = true;
    if (sample) { setReport(demoOwner().report); return; }
    if (!online || !supabase) { setReport(null); return; }
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    supabase.from('crm_tour_events').select('kind, session, room, text, seconds, created_at').eq('record_id', property.id).gte('created_at', since).limit(20000)
      .then(({ data }) => { if (live) setReport(data?.length ? ownerReport(data as TourEvent[], rooms, new Date()) : null); });
    return () => { live = false; };
  }, [property.id, online, sample, rooms]);
  const viewings = sample ? demoOwner().viewings : records.filter((r) => r.entity === 'cita_inmo' && r.data.inmueble === property.id && typeof r.data.cuando === 'string' && (r.data.cuando as string) >= new Date().toISOString().slice(0, 16)).map((r) => String(r.data.cuando).replace('T', ' ')).sort().slice(0, 8);
  return <section className="space-y-3">
    <h3 className="text-sm font-semibold">{text.insightsTitle}</h3>
    {report ? <OwnerReportView report={report} viewings={viewings} text={text} language={language} tone="crm" />
      : <p className="rounded-2xl border p-5 text-sm" style={surface}>{text.noData}</p>}
  </section>;
}
