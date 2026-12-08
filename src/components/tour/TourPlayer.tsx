import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapIcon, Maximize2, Minimize2, Pause, Play } from 'lucide-react';
import { exits, startRoom } from '@shared/blueprint/tour';
import type { PropertyTour, TourRoom } from '@shared/blueprint/tour';
import type { TourText } from '@/i18n/tour';
import { PanoramaViewer } from './PanoramaViewer';
import { PlanMap } from './PlanMap';

// The immersive part of a tour: the room you stand in, doors to walk
// through, the plan with where you look, and the list of rooms.
export function TourPlayer({ rooms, start, plan, resolve, text, onRoom, onPick, overlay, className = '', compact = false }: {
  rooms: TourRoom[]; start?: string; plan?: string; resolve: (ref?: string) => string; text: TourText;
  onRoom?: (id: string) => void; onPick?: (yaw: number, pitch: number) => void; overlay?: React.ReactNode; className?: string; compact?: boolean;
}) {
  const tour = useMemo<PropertyTour>(() => ({ v: 1, rooms, start, published: true }), [rooms, start]);
  const [current, setCurrent] = useState(() => startRoom(tour)?.id ?? '');
  const [fade, setFade] = useState(false);
  const [yaw, setYaw] = useState(0);
  const [showPlan, setShowPlan] = useState(!compact);
  const [auto, setAuto] = useState(false);
  const [full, setFull] = useState(false);
  const visited = useRef(new Set<string>());
  const root = useRef<HTMLDivElement>(null);
  const room = rooms.find((r) => r.id === current) ?? startRoom(tour);
  useEffect(() => { if (!rooms.some((r) => r.id === current)) setCurrent(startRoom(tour)?.id ?? ''); }, [rooms, current, tour]);
  useEffect(() => { if (room) { visited.current.add(room.id); onRoom?.(room.id); } }, [room?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (id: string) => {
    if (id === room?.id) return;
    setFade(true);
    window.setTimeout(() => { setCurrent(id); setFade(false); }, 220);
  };
  // Auto tour: every room with a photo, eight seconds each.
  useEffect(() => {
    if (!auto) return;
    const withImage = rooms.filter((r) => r.image);
    const t = window.setInterval(() => {
      const i = withImage.findIndex((r) => r.id === current);
      const next = withImage[(i + 1) % withImage.length];
      if (next) go(next.id);
    }, 8000);
    return () => window.clearInterval(t);
  }, [auto, current, rooms]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen?.().catch(() => {}); };

  if (!room) return <div className={`grid place-items-center bg-neutral-900 text-white/70 ${className}`}>{text.noImage}</div>;
  const name = (id: string) => rooms.find((r) => r.id === id)?.name ?? id;
  const hotspots = exits(tour, room.id).filter((e) => e.placed).map((e) => ({ to: e.to, yaw: e.yaw!, pitch: e.pitch!, label: name(e.to) }));
  const unplaced = exits(tour, room.id).filter((e) => !e.placed);
  const src = resolve(room.image);

  return <div ref={root} className={`relative isolate overflow-hidden bg-neutral-950 text-white ${className}`} style={{ ['--tour-accent' as string]: '#e8475f' }}>
    <PanoramaViewer key={`${room.id}:${src}:${room.kind}`} src={src} kind={room.kind} hotspots={[...hotspots, ...(room.kind === 'photo' || !src ? unplaced.map((e) => ({ to: e.to, yaw: 0, pitch: 0, label: name(e.to) })) : [])]}
      onHotspot={go} onPick={onPick} onLook={setYaw} text={text} autoRotate={!onPick} className="absolute inset-0 h-full w-full" />
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 z-20 bg-black transition-opacity duration-200 ${fade ? 'opacity-100' : 'opacity-0'}`} />
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-28 bg-gradient-to-b from-black/55 to-transparent" />
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-40 bg-gradient-to-t from-black/70 to-transparent" />

    <div className="absolute left-3 top-3 z-30 flex max-w-[70%] flex-col gap-1 md:left-5 md:top-5">
      <p aria-live="polite" className="text-lg font-semibold drop-shadow md:text-2xl">{room.name}</p>
      {room.note && <p className="text-xs text-white/85 drop-shadow md:text-sm">{room.note}</p>}
    </div>
    <div className="absolute right-3 top-3 z-30 flex gap-1.5 md:right-5 md:top-5">
      {rooms.filter((r) => r.image).length > 1 && <button type="button" onClick={() => setAuto(!auto)} aria-pressed={auto} title={auto ? text.stop : text.autoplay} aria-label={auto ? text.stop : text.autoplay} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 backdrop-blur hover:bg-black/65">{auto ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>}
      <button type="button" onClick={() => setShowPlan(!showPlan)} aria-pressed={showPlan} aria-label={text.plan} title={text.plan} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 backdrop-blur hover:bg-black/65"><MapIcon className="h-4 w-4" /></button>
      {!compact && typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button" onClick={toggleFull} aria-label={full ? text.exitFullscreen : text.fullscreen} title={full ? text.exitFullscreen : text.fullscreen} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 backdrop-blur hover:bg-black/65">{full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>}
    </div>

    {showPlan && <div className="absolute right-3 top-16 z-30 w-44 rounded-2xl border border-white/15 bg-black/45 p-2 shadow-2xl backdrop-blur-md md:right-5 md:top-20 md:w-64">
      <PlanMap rooms={rooms} current={room.id} onRoom={go} plan={resolve(plan) || undefined} lookYaw={yaw} visited={visited.current} dark label={text.plan} />
    </div>}

    <nav aria-label={text.rooms} className="sh-scroll-x absolute inset-x-0 bottom-3 z-30 flex gap-2 px-3 md:bottom-5 md:px-5">
      {rooms.map((r) => <button key={r.id} type="button" onClick={() => go(r.id)} aria-current={r.id === room.id ? 'true' : undefined}
        className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold backdrop-blur-md transition ${r.id === room.id ? 'border-white bg-white text-neutral-900' : 'border-white/30 bg-black/35 text-white hover:bg-black/55'}`}>{r.name}</button>)}
    </nav>
    {overlay}
  </div>;
}
