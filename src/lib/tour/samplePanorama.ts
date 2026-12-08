// Procedural 360° rooms for the demo and the editor preview. Each sample is a
// box room drawn into an equirectangular image (2:1), so the same viewer that
// shows a real 360 photo shows these. Doors drawn here line up with the door
// hotspots of the sample tour (see doorAngle).
export type Wall = 'N' | 'E' | 'S' | 'W';
export interface SampleRoomSpec {
  a: number; b: number;                 // half width (x) and half depth (z), metres
  wall: [number, number, number]; floor: [number, number, number]; ceiling?: [number, number, number];
  windows: { wall: Wall; from: number; to: number; low?: number; high?: number }[];
  doors: { wall: Wall; at: number }[];
  rug?: [number, number, number];
  tiles?: boolean;
}
const EYE = 1.6, HEIGHT = 2.7, DOOR_H = 2.1, DOOR_W = 0.9;
const RAD = Math.PI / 180;

/** Direction of a point on a wall, as the viewer's yaw (degrees, 0 = north, clockwise) and pitch. */
export function doorAngle(spec: Pick<SampleRoomSpec, 'a' | 'b'>, wall: Wall, at: number, height = 1.05) {
  const [x, z] = wall === 'N' ? [at, spec.b] : wall === 'S' ? [at, -spec.b] : wall === 'E' ? [spec.a, at] : [-spec.a, at];
  const d = Math.hypot(x, z);
  return { yaw: Math.round(Math.atan2(x, z) / RAD), pitch: Math.round(Math.atan2(height - EYE, d) / RAD) };
}

const mix = (c: number[], k: number) => c.map((v) => Math.max(0, Math.min(255, v * k)));
const SHADE: Record<Wall, number> = { N: 1, E: 0.9, S: 0.82, W: 0.94 };

/** Paints the room; returns a data URL (empty string where canvas is unavailable, e.g. tests). */
export function paintRoom(spec: SampleRoomSpec, width = 1536): string {
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return '';
  const W = width, H = width / 2;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  let ctx: CanvasRenderingContext2D | null = null;
  try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
  if (!ctx) return '';
  const img = ctx.createImageData(W, H);
  const px = img.data;
  const ceiling = spec.ceiling ?? [246, 244, 240];
  for (let col = 0; col < W; col++) {
    const yaw = (col / W) * 2 * Math.PI - Math.PI;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const tx = Math.abs(sx) > 1e-6 ? spec.a / Math.abs(sx) : Infinity;
    const tz = Math.abs(cz) > 1e-6 ? spec.b / Math.abs(cz) : Infinity;
    const d = Math.min(tx, tz);
    const wall: Wall = tz < tx ? (cz > 0 ? 'N' : 'S') : (sx > 0 ? 'E' : 'W');
    const u = wall === 'N' || wall === 'S' ? d * sx : d * cz;
    const cornerDist = Math.min(Math.abs(Math.abs(u) - (wall === 'N' || wall === 'S' ? spec.a : spec.b)), 1);
    const corner = 0.86 + 0.14 * Math.min(1, cornerDist * 3);
    for (let row = 0; row < H; row++) {
      const pitch = Math.PI / 2 - (row / H) * Math.PI;
      const tp = Math.tan(pitch);
      const v = EYE + d * tp;              // height where this ray meets the wall
      let c: number[];
      if (v >= HEIGHT) {
        const r = (HEIGHT - EYE) / tp;     // horizontal distance on the ceiling
        c = mix(ceiling, 0.92 + 0.08 * Math.max(0, 1 - r / 6));
        if (r < 0.35 && r > 0.3) c = mix(ceiling, 0.8);            // lamp ring
      } else if (v <= 0) {
        const r = EYE / -tp;
        const fx = r * sx, fz = r * cz;
        if (spec.tiles) {
          const grid = (Math.abs((fx + 50) % 0.6) < 0.012 || Math.abs((fz + 50) % 0.6) < 0.012);
          c = mix(spec.floor, grid ? 0.82 : 1 - 0.05 * ((Math.floor((fx + 50) / 0.6) + Math.floor((fz + 50) / 0.6)) % 2));
        } else {
          const plank = Math.floor((fx + 50) / 0.19);
          const seam = Math.abs(((fx + 50) % 0.19)) < 0.008 || Math.abs(((fz + 50 + plank * 0.7) % 1.4)) < 0.008;
          c = mix(spec.floor, seam ? 0.78 : 0.94 + 0.08 * ((plank * 7919) % 5) / 5);
        }
        if (spec.rug && Math.abs(fx) < spec.a * 0.45 && Math.abs(fz) < spec.b * 0.35) c = mix(spec.rug, Math.abs(fx) > spec.a * 0.42 || Math.abs(fz) > spec.b * 0.32 ? 0.8 : 1);
        c = mix(c, 0.75 + 0.25 * Math.min(1, r / 1.2));           // soft contact shadow under the camera
      } else {
        c = mix(spec.wall, SHADE[wall] * corner);
        if (v < 0.09) c = mix([255, 255, 255], SHADE[wall] * 0.95); // skirting board
        for (const w of spec.windows) if (w.wall === wall && u >= w.from && u <= w.to) {
          const lo = w.low ?? 0.9, hi = w.high ?? 2.3;
          if (v >= lo && v <= hi) {
            const frame = u - w.from < 0.05 || w.to - u < 0.05 || v - lo < 0.05 || hi - v < 0.05 || Math.abs(u - (w.from + w.to) / 2) < 0.025;
            c = frame ? [250, 250, 248] : [Math.round(150 + 80 * (v - lo) / (hi - lo)), Math.round(196 + 40 * (v - lo) / (hi - lo)), 245];
          }
          if (Math.abs(v - lo) < 0.03) c = [235, 233, 228];
        }
        for (const door of spec.doors) if (door.wall === wall && Math.abs(u - door.at) <= DOOR_W / 2 && v <= DOOR_H) {
          const frame = DOOR_W / 2 - Math.abs(u - door.at) < 0.05 || DOOR_H - v < 0.05;
          c = frame ? [252, 252, 250] : mix([70, 64, 58], 0.55 + 0.45 * (v / DOOR_H));
        }
      }
      const i = (row * W + col) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.86);
}

// ── The demo flat ────────────────────────────────────────────────────────────
export const SAMPLE_ROOMS: Record<string, SampleRoomSpec> = {
  salon: { a: 2.8, b: 2.2, wall: [238, 232, 222], floor: [176, 134, 92], rug: [196, 70, 74], windows: [{ wall: 'N', from: -1.6, to: 1.6, low: 0.35 }], doors: [{ wall: 'E', at: -1.1 }, { wall: 'S', at: 1.6 }, { wall: 'S', at: -1.8 }] },
  cocina: { a: 1.7, b: 1.5, wall: [231, 236, 232], floor: [214, 210, 204], tiles: true, windows: [{ wall: 'E', from: -0.6, to: 0.6, low: 1.05 }], doors: [{ wall: 'W', at: -0.6 }] },
  dormitorio: { a: 1.9, b: 1.8, wall: [226, 231, 238], floor: [168, 128, 90], rug: [118, 138, 168], windows: [{ wall: 'S', from: -0.8, to: 0.8 }], doors: [{ wall: 'N', at: -0.6 }] },
  bano: { a: 1.1, b: 1.2, wall: [240, 240, 240], floor: [200, 205, 208], tiles: true, windows: [{ wall: 'E', from: -0.25, to: 0.25, low: 1.5, high: 2.1 }], doors: [{ wall: 'N', at: 0 }] },
  terraza: { a: 3.0, b: 1.4, wall: [244, 238, 226], floor: [190, 160, 130], tiles: true, ceiling: [150, 200, 240], windows: [{ wall: 'N', from: -2.8, to: 2.8, low: 1.0, high: 2.69 }, { wall: 'E', from: -1.2, to: 1.2, low: 1.0, high: 2.69 }], doors: [{ wall: 'S', at: -0.8 }] },
};

const cache = new Map<string, string>();
/** Data URL for `sample:<name>`, painted once per page. */
export function sampleImage(ref: string): string {
  const name = ref.replace(/^sample:/, '');
  const spec = SAMPLE_ROOMS[name];
  if (!spec) return '';
  if (!cache.has(name)) cache.set(name, paintRoom(spec));
  return cache.get(name) ?? '';
}
