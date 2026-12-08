import { describe, expect, it } from 'vitest';
import { exits, monthlyPayment, neighbours, ownerReport, ownsAsset, parseTour, publicFacts, publish, questionTopic, TOKEN_RE, tourAssets, tourReady } from './tour.ts';
import type { TourEvent } from './tour.ts';

const app = '11111111-1111-1111-1111-111111111111';
const rec = '22222222-2222-2222-2222-222222222222';
const img = (n: number) => `${app}/${rec}/3333333${n}-3333-3333-3333-333333333333.jpg`;

describe('parseTour', () => {
  it('returns an empty draft for anything that is not a tour', () => {
    expect(parseTour(null)).toEqual({ v: 1, rooms: [], published: false });
    expect(parseTour('x').rooms).toEqual([]);
  });
  it('keeps valid rooms, clamps rectangles and drops doors to missing rooms', () => {
    const t = parseTour({ published: true, plan: img(0), start: 'salon', rooms: [
      { id: 'salon', name: ' Salón ', kind: 'pano', image: img(1), rect: { x: -1, y: 0.2, w: 2, h: 0.5 }, doors: [{ to: 'cocina', yaw: 400, pitch: 0 }, { to: 'nope', yaw: 0, pitch: 0 }] },
      { id: 'cocina', name: 'Cocina', kind: 'photo', image: '../../etc/passwd', rect: { x: 0.5, y: 0, w: 0.2, h: 0.2 }, doors: [] },
      { id: 'salon', name: 'dup', rect: {} },
      { id: 'bad id!', name: 'x', rect: {} },
    ] });
    expect(t.published).toBe(true);
    expect(t.rooms.map((r) => r.id)).toEqual(['salon', 'cocina']);
    expect(t.rooms[0]).toMatchObject({ name: 'Salón', rect: { x: 0, y: 0.2, w: 1, h: 0.5 }, doors: [{ to: 'cocina', yaw: 180, pitch: 0 }] });
    expect(t.rooms[1].image).toBeUndefined();
    expect(t.start).toBe('salon');
    expect(tourAssets(t)).toEqual([img(0), img(1)]);
  });
  it('rejects weak tokens', () => {
    expect(parseTour({ rooms: [], token: 'short' }).token).toBeUndefined();
    expect(TOKEN_RE.test(publish(parseTour({}), true).token!)).toBe(true);
  });
});

describe('publishing and links', () => {
  it('keeps the same links when the tour is toggled', () => {
    const on = publish(parseTour({}), true);
    const off = publish(on, false);
    expect(off.published).toBe(false);
    expect(off.token).toBe(on.token);
    expect(off.ownerToken).toBe(on.ownerToken);
    expect(on.token).not.toBe(on.ownerToken);
  });
  it('only signs assets of the same app and record', () => {
    expect(ownsAsset(img(1), app, rec)).toBe(true);
    expect(ownsAsset(img(1), app, '99999999-9999-9999-9999-999999999999')).toBe(false);
  });
  it('is ready once a room has an image', () => {
    expect(tourReady(parseTour({ rooms: [{ id: 'a', rect: {} }] }))).toBe(false);
    expect(tourReady(parseTour({ rooms: [{ id: 'a', image: img(1), rect: {} }] }))).toBe(true);
  });
});

describe('plan geometry', () => {
  const t = parseTour({ rooms: [
    { id: 'a', rect: { x: 0, y: 0, w: 0.5, h: 0.5 }, doors: [] },
    { id: 'b', rect: { x: 0.5, y: 0, w: 0.5, h: 0.5 }, doors: [] },
    { id: 'c', rect: { x: 0, y: 0.5, w: 0.5, h: 0.5 }, doors: [] },
    { id: 'd', rect: { x: 0.7, y: 0.7, w: 0.3, h: 0.3 }, doors: [] },
  ] });
  it('finds rooms that share a wall', () => {
    expect(neighbours(t, 'a').sort()).toEqual(['b', 'c']);
    expect(neighbours(t, 'd')).toEqual([]);
  });
  it('lists placed doors before suggested ones', () => {
    const withDoor = parseTour({ ...t, rooms: t.rooms.map((r) => r.id === 'a' ? { ...r, doors: [{ to: 'c', yaw: 90, pitch: -5 }] } : r) });
    expect(exits(withDoor, 'a')).toEqual([{ to: 'c', yaw: 90, pitch: -5, placed: true }, { to: 'b', placed: false }]);
  });
});

describe('public facts', () => {
  it('only lets whitelisted fields through', () => {
    const f = publicFacts({ precio: 389000, habitaciones: 3, telefono_propietario: '600', notas: 'secret', comision: 3, descripcion: 'Luminoso' });
    expect(f).toEqual({ precio: 389000, habitaciones: 3, descripcion: 'Luminoso' });
  });
  it('computes a mortgage payment', () => {
    expect(Math.round(monthlyPayment(389000))).toBe(1312);
    expect(monthlyPayment(0)).toBe(0);
  });
});

describe('owner report', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  const at = (d: number) => new Date(now.getTime() - d * 864e5).toISOString();
  const ev = (e: Partial<TourEvent>): TourEvent => ({ kind: 'view', session: 's1', created_at: at(1), ...e });
  const events: TourEvent[] = [
    ev({ session: 's1' }), ev({ session: 's2' }), ev({ session: 's2', created_at: at(2) }), ev({ session: 'old', created_at: at(10) }),
    ev({ kind: 'time', session: 's1', room: 'salon', seconds: 120 }), ev({ kind: 'time', session: 's1', room: 'terraza', seconds: 60 }),
    ev({ kind: 'time', session: 's2', room: 'salon', seconds: 9999 }),
    ev({ kind: 'question', text: '¿Cuánto es la comunidad?' }), ev({ kind: 'question', text: 'gastos de IBI' }), ev({ kind: 'question', text: '¿Se puede negociar?' }),
    ev({ kind: 'qualified', session: 's1' }), ev({ kind: 'qualified', session: 's1' }), ev({ kind: 'booking', session: 's1' }),
  ];
  const r = ownerReport(events, [{ id: 'salon', name: 'Salón' }, { id: 'terraza', name: 'Terraza' }, { id: 'bano', name: 'Baño' }], now);
  it('counts unique visitors this week and last week', () => {
    expect(r.visitors).toBe(2);
    expect(r.previousVisitors).toBe(1);
  });
  it('caps time per event and averages per visitor', () => {
    expect(r.avgSeconds).toBe(Math.round((180 + 600) / 2));
  });
  it('ranks rooms by attention and groups questions by topic', () => {
    expect(r.rooms[0]).toMatchObject({ id: 'salon' });
    expect(r.rooms.at(-1)).toMatchObject({ id: 'bano', share: 0 });
    expect(r.topQuestions[0]).toEqual({ topic: 'costs', count: 2 });
    expect(r.qualified).toBe(1);
    expect(r.bookings).toBe(1);
  });
  it('maps questions to topics', () => {
    expect(questionTopic('Is there a garage?')).toBe('parking');
    expect(questionTopic('¿Le da el sol?')).toBe('light');
    expect(questionTopic('hola')).toBe('other');
  });
});
