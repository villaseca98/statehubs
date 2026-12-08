import { useRef, useState } from 'react';
import type { TourRect, TourRoom } from '@shared/blueprint/tour';

// The floor plan with its rooms. Buyers tap a room to jump there and see
// which way they are looking; in the editor the agent drags to draw rooms.
export function PlanMap({ rooms, current, onRoom, plan, lookYaw, visited, onDraw, dark = false, className = '', label }: {
  rooms: TourRoom[]; current?: string; onRoom: (id: string) => void; plan?: string; lookYaw?: number; visited?: Set<string>;
  onDraw?: (rect: TourRect) => void; dark?: boolean; className?: string; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(10 / 7);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const rectOf = (d: NonNullable<typeof drag>): TourRect => ({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) });
  const cur = rooms.find((r) => r.id === current);
  const line = dark ? 'rgba(255,255,255,.55)' : 'rgba(22,22,22,.45)';

  return <div ref={box} role="group" aria-label={label} className={`relative w-full select-none ${onDraw ? 'cursor-crosshair touch-none' : ''} ${className}`} style={{ aspectRatio: String(aspect) }}
    onPointerDown={onDraw ? (e) => { if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.planBg) return; const p = at(e); box.current!.setPointerCapture(e.pointerId); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); } : undefined}
    onPointerMove={onDraw && drag ? (e) => { const p = at(e); setDrag({ ...drag, x1: p.x, y1: p.y }); } : undefined}
    onPointerUp={onDraw && drag ? () => { const r = rectOf(drag); setDrag(null); if (r.w > 0.04 && r.h > 0.04) onDraw(r); } : undefined}>
    {plan ? <img data-plan-bg="1" src={plan} alt="" draggable={false} onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setAspect(i.naturalWidth / i.naturalHeight); }}
      className={`absolute inset-0 h-full w-full object-fill ${dark ? 'opacity-70 invert' : 'opacity-90'}`} />
      : <div data-plan-bg="1" className="absolute inset-0 rounded-xl" style={{ backgroundImage: `linear-gradient(${dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'} 1px, transparent 1px), linear-gradient(90deg, ${dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'} 1px, transparent 1px)`, backgroundSize: '5% 7.14%' }} />}
    {rooms.map((r) => {
      const on = r.id === current, seen = visited?.has(r.id);
      return <button key={r.id} type="button" onClick={() => onRoom(r.id)} aria-pressed={on} aria-label={r.name}
        className="absolute grid content-start justify-items-center overflow-hidden rounded-[6px] border-2 p-1 text-center text-[10px] font-semibold leading-tight transition sm:text-xs"
        style={{ left: `${r.rect.x * 100}%`, top: `${r.rect.y * 100}%`, width: `${r.rect.w * 100}%`, height: `${r.rect.h * 100}%`,
          borderColor: on ? 'var(--tour-accent, #b41636)' : line,
          background: on ? 'color-mix(in srgb, var(--tour-accent, #b41636) 28%, transparent)' : plan ? 'transparent' : seen ? (dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.06)') : (dark ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.75)'),
          color: dark ? '#fff' : '#161616' }}>
        <span className="line-clamp-2 drop-shadow-sm">{r.name}</span>
      </button>;
    })}
    {cur && lookYaw !== undefined && <svg aria-hidden="true" className="pointer-events-none absolute" viewBox="-50 -50 100 100"
      style={{ left: `${(cur.rect.x + cur.rect.w / 2) * 100}%`, top: `${(cur.rect.y + cur.rect.h / 2) * 100}%`, width: 56, height: 56, transform: `translate(-50%,-50%) rotate(${lookYaw}deg)` }}>
      <path d="M0 0 L-24 -44 A50 50 0 0 1 24 -44 Z" fill="var(--tour-accent, #b41636)" opacity=".45" />
      <circle r="7" fill="#fff" stroke="var(--tour-accent, #b41636)" strokeWidth="4" />
    </svg>}
    {drag && (() => { const r = rectOf(drag); return <div className="pointer-events-none absolute rounded-[6px] border-2 border-dashed" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, borderColor: 'var(--tour-accent, #b41636)', background: 'color-mix(in srgb, var(--tour-accent, #b41636) 12%, transparent)' }} />; })()}
  </div>;
}
