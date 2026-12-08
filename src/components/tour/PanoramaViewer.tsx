import { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Minus, Plus } from 'lucide-react';
import type { TourText } from '@/i18n/tour';

// A 360° room. Equirectangular images (2:1) are wrapped on the inside of a
// sphere with three.js; "photo" rooms show a flat image with a slow pan.
// Yaw 0 is the centre of the image, growing to the right; pitch is up.
// Door hotspots are HTML on top of the canvas, projected every frame.
export interface Hotspot { to: string; yaw: number; pitch: number; label: string }
type Three = typeof import('three');

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const norm = (yaw: number) => ((((yaw + 180) % 360) + 360) % 360) - 180;

export function PanoramaViewer({ src, kind, hotspots, onHotspot, onPick, onLook, initialYaw = 0, text, autoRotate = true, className = '' }: {
  src: string; kind: 'pano' | 'photo'; hotspots: Hotspot[]; onHotspot: (to: string) => void; text: TourText;
  onPick?: (yaw: number, pitch: number) => void; onLook?: (yaw: number) => void; initialYaw?: number; autoRotate?: boolean; className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const spots = useRef<(HTMLButtonElement | null)[]>([]);
  const view = useRef({ yaw: initialYaw, pitch: 0, fov: 75, idle: 0, interacted: false });
  const [mode, setMode] = useState<'loading' | 'webgl' | 'flat'>(kind === 'photo' ? 'flat' : 'loading');
  const [ready, setReady] = useState(false);
  const hotRef = useRef(hotspots); hotRef.current = hotspots;
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const lookRef = useRef(onLook); lookRef.current = onLook;

  useEffect(() => { view.current = { yaw: initialYaw, pitch: 0, fov: 75, idle: 0, interacted: false }; setReady(false); }, [src, initialYaw]);

  useEffect(() => {
    if (kind === 'photo' || !src) { setMode('flat'); return; }
    let disposed = false, raf = 0;
    let cleanup = () => {};
    (async () => {
      let THREE: Three;
      try { THREE = await import('three'); } catch { setMode('flat'); return; }
      const el = host.current;
      if (disposed || !el) return;
      let renderer: InstanceType<Three['WebGLRenderer']>;
      try {
        const probe = document.createElement('canvas');
        if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('no webgl');
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      } catch { setMode('flat'); return; }
      setMode('webgl');
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.className = 'absolute inset-0 h-full w-full touch-none';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      el.prepend(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1100);
      const geometry = new THREE.SphereGeometry(500, 72, 48);
      geometry.scale(-1, 1, 1);
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
      scene.add(new THREE.Mesh(geometry, material));
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(src, (tex) => {
        if (disposed) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        material.map = tex; material.needsUpdate = true; setReady(true);
      }, undefined, () => setMode('flat'));

      const size = () => {
        const w = el.clientWidth || 1, h = el.clientHeight || 1;
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      };
      size();
      const ro = new ResizeObserver(size); ro.observe(el);
      const target = new THREE.Vector3(), tmp = new THREE.Vector3();
      // Inside the flipped three.js sphere, image column u faces (cos 2πu, 0, sin 2πu); yaw 0 is the image centre (u = ½).
      const dir = (yaw: number, pitch: number, out: InstanceType<Three['Vector3']>) => {
        const lon = (yaw + 180) * RAD, lat = pitch * RAD;
        return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      };
      let lastLook = NaN, last = performance.now();
      const tick = (now: number) => {
        const v = view.current, dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (autoRotate && !v.interacted && !pickRef.current) v.yaw = norm(v.yaw + dt * 3);
        camera.fov = v.fov; camera.updateProjectionMatrix();
        camera.lookAt(dir(v.yaw, v.pitch, target));
        renderer.render(scene, camera);
        const w = el.clientWidth, h = el.clientHeight;
        hotRef.current.forEach((s, i) => {
          const node = spots.current[i];
          if (!node) return;
          dir(s.yaw, s.pitch, tmp).multiplyScalar(100);
          const p = tmp.clone().project(camera);
          const visible = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2 && tmp.clone().normalize().dot(target.clone().normalize()) > 0;
          node.style.opacity = visible ? '1' : '0';
          node.style.pointerEvents = visible ? 'auto' : 'none';
          node.style.transform = `translate(-50%, -50%) translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px)`;
        });
        if (Math.abs(v.yaw - lastLook) > 1 || Number.isNaN(lastLook)) { lastLook = v.yaw; lookRef.current?.(v.yaw); }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

      // Drag, wheel and pinch.
      const pointers = new Map<number, { x: number; y: number }>();
      let pinch = 0, moved = 0;
      const down = (e: PointerEvent) => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; view.current.interacted = true; renderer.domElement.setPointerCapture(e.pointerId); };
      const move = (e: PointerEvent) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const v = view.current;
        if (pointers.size === 2) {
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) v.fov = clamp(v.fov * (pinch / d), 35, 90);
          pinch = d; return;
        }
        const k = v.fov / (el.clientHeight || 1);
        v.yaw = norm(v.yaw - (e.clientX - prev.x) * k);
        v.pitch = clamp(v.pitch + (e.clientY - prev.y) * k, -85, 85);
        moved += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      };
      const up = (e: PointerEvent) => {
        pointers.delete(e.pointerId); pinch = 0;
        if (moved < 6 && pickRef.current) {
          const r = renderer.domElement.getBoundingClientRect();
          const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
          const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
          const d = ray.ray.direction;
          const lon = Math.atan2(d.z, d.x) / RAD, lat = Math.asin(clamp(d.y, -1, 1)) / RAD;
          pickRef.current(Math.round(norm(lon - 180)), Math.round(clamp(lat, -80, 80)));
        }
      };
      const wheel = (e: WheelEvent) => { e.preventDefault(); view.current.interacted = true; view.current.fov = clamp(view.current.fov + e.deltaY * 0.04, 35, 90); };
      const c = renderer.domElement;
      c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', wheel, { passive: false });
      cleanup = () => {
        cancelAnimationFrame(raf); ro.disconnect();
        c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel);
        material.map?.dispose(); material.dispose(); geometry.dispose(); renderer.dispose(); c.remove();
      };
      if (disposed) cleanup();
    })();
    return () => { disposed = true; cancelAnimationFrame(raf); cleanup(); };
  }, [src, kind, autoRotate]);

  const zoom = (d: number) => { view.current.interacted = true; view.current.fov = clamp(view.current.fov + d, 35, 90); };
  const keys = (e: React.KeyboardEvent) => {
    const v = view.current, step = 10;
    if (e.key === 'ArrowLeft') v.yaw = norm(v.yaw - step); else if (e.key === 'ArrowRight') v.yaw = norm(v.yaw + step);
    else if (e.key === 'ArrowUp') v.pitch = clamp(v.pitch + step, -85, 85); else if (e.key === 'ArrowDown') v.pitch = clamp(v.pitch - step, -85, 85);
    else if (e.key === '+' || e.key === '=') zoom(-8); else if (e.key === '-') zoom(8); else return;
    v.interacted = true; e.preventDefault();
  };

  if (!src) return <div className={`grid place-items-center bg-neutral-900 text-sm text-white/70 ${className}`}>{text.noImage}</div>;

  if (mode === 'flat') {
    return <div className={`relative overflow-hidden bg-neutral-900 ${className}`}>
      {kind === 'photo'
        ? <img src={src} alt="" className="sh-tour-pan absolute inset-0 h-full w-full object-cover" />
        : <div className="sh-scroll-x absolute inset-0 overflow-x-auto"><img src={src} alt="" className="h-full max-w-none" /></div>}
      {kind === 'pano' && <p className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-xs text-white backdrop-blur">{text.noWebgl}</p>}
      <div className="absolute inset-x-0 bottom-24 flex flex-wrap justify-center gap-2 px-3 md:bottom-6">
        {hotspots.map((s) => <button key={s.to} type="button" onClick={() => onHotspot(s.to)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/90 px-4 text-sm font-semibold text-neutral-900 shadow-lg backdrop-blur transition hover:bg-white"><ArrowUpCircle className="h-4 w-4" aria-hidden="true" />{s.label}</button>)}
      </div>
    </div>;
  }

  return <div ref={host} tabIndex={0} role="application" aria-label={text.drag} onKeyDown={keys}
    className={`relative overflow-hidden bg-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${onPick ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'} ${className}`}>
    {!ready && <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-white/70"><span className="inline-flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />{text.loadingRoom}</span></div>}
    {hotspots.map((s, i) => <button key={`${s.to}-${i}`} ref={(n) => { spots.current[i] = n; }} type="button" onClick={() => onHotspot(s.to)} aria-label={text.enter(s.label)}
      className="group absolute left-0 top-0 z-10 flex flex-col items-center gap-1.5 opacity-0 transition-opacity duration-200 will-change-transform">
      <span className="relative grid h-12 w-12 place-items-center rounded-full border-2 border-white/90 bg-white/20 shadow-[0_8px_30px_rgba(0,0,0,.35)] backdrop-blur-md transition group-hover:scale-110 group-hover:bg-white/35 motion-reduce:transform-none">
        <span className="absolute inset-0 animate-ping rounded-full border border-white/60 motion-reduce:hidden" />
        <ArrowUpCircle className="h-6 w-6 text-white drop-shadow" aria-hidden="true" />
      </span>
      <span className="whitespace-nowrap rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{s.label}</span>
    </button>)}
    <div className="absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-1 md:flex">
      <button type="button" onClick={() => zoom(-10)} aria-label={text.zoomIn} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/65"><Plus className="h-4 w-4" /></button>
      <button type="button" onClick={() => zoom(10)} aria-label={text.zoomOut} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/65"><Minus className="h-4 w-4" /></button>
    </div>
  </div>;
}
