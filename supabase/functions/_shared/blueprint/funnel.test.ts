import { describe, expect, it } from 'vitest';
import type { AppRecord } from './types';
import { listingFunnel, normalizeSource, portalStats, upsertPortalStat, weekStart } from './funnel';

const now = new Date('2026-12-09T10:00:00'); // a Wednesday
const home = (data: Record<string, unknown> = {}): AppRecord => ({ id: 'h', entity: 'inmueble', data: { precio: 300000, ...data } as AppRecord['data'] });
const contact = (id: string, origen: string, extra: Record<string, unknown> = {}): AppRecord => ({ id, entity: 'contacto_inmo', data: { nombre: id, origen, tipo: 'comprador', alta: '2026-12-08', ...extra } as AppRecord['data'] });

describe('normalizeSource', () => {
  it('maps portals, utm values and channels', () => {
    expect(normalizeSource('Idealista.com')).toBe('idealista');
    expect(normalizeSource('fotocasa')).toBe('fotocasa');
    expect(normalizeSource('instagram')).toBe('redes');
    expect(normalizeSource('web_chat')).toBe('web');
    expect(normalizeSource('cartel')).toBe('directo');
    expect(normalizeSource('')).toBe('desconocido');
    expect(normalizeSource('algo raro')).toBe('desconocido');
  });
});

describe('weekStart', () => {
  it('returns the Monday', () => {
    expect(weekStart(now)).toBe('2026-12-07');
    expect(weekStart(new Date('2026-12-13T23:00:00'))).toBe('2026-12-07');
    expect(weekStart(new Date('2026-12-14T00:30:00'))).toBe('2026-12-14');
  });
});

describe('portal stats', () => {
  it('cleans rows, snaps weeks to Monday and keeps the last row per week and portal', () => {
    const h = home({ portal_stats: [
      { semana: '2026-12-09', fuente: 'idealista', visitas: 100, contactos: 2 },
      { semana: '2026-12-07', fuente: 'idealista', visitas: 120, contactos: 3 },
      { semana: 'mal', fuente: 'idealista', visitas: 5 },
      { semana: '2026-12-07', fuente: 'fotocasa', visitas: -4, contactos: 'x' },
    ] });
    expect(portalStats(h)).toEqual([
      { semana: '2026-12-07', fuente: 'fotocasa', visitas: 0, contactos: 0 },
      { semana: '2026-12-07', fuente: 'idealista', visitas: 120, contactos: 3 },
    ]);
  });
  it('upserts and removes with zeros', () => {
    const h = home({ portal_stats: [{ semana: '2026-12-07', fuente: 'idealista', visitas: 10, contactos: 1 }] });
    expect(upsertPortalStat(h, { semana: '2026-12-10', fuente: 'idealista', visitas: 50, contactos: 2 })).toEqual([{ semana: '2026-12-07', fuente: 'idealista', visitas: 50, contactos: 2 }]);
    expect(upsertPortalStat(h, { semana: '2026-12-07', fuente: 'idealista', visitas: 0, contactos: 0 })).toEqual([]);
  });
});

describe('listingFunnel', () => {
  it('says there is no data yet', () => {
    const f = listingFunnel({ property: home(), records: [], now });
    expect(f.empty).toBe(true);
    expect(f.alerts[0].level).toBe('info');
  });

  it('adds own page events, portal stats, contacts, viewings and offers by source', () => {
    const records = [
      contact('a', 'idealista', { telefono: '600' }),
      contact('b', 'idealista', { oferta: 280000 }),
      contact('c', 'instagram', { telefono: '611' }),
      contact('d', 'idealista', { tipo: 'vendedor' }), // not a buyer
      { id: 'v1', entity: 'cita_inmo', data: { inmueble: 'h', contacto: 'a' } },
      { id: 'v2', entity: 'cita_inmo', data: { inmueble: 'otra', contacto: 'b' } },
    ] as AppRecord[];
    const events = [
      { kind: 'view', session: 's1', source: 'idealista', created_at: '2026-12-08T10:00:00Z' },
      { kind: 'view', session: 's1', source: 'idealista', created_at: '2026-12-08T10:05:00Z' },
      { kind: 'view', session: 's2', created_at: '2026-12-08T11:00:00Z' },
      { kind: 'whatsapp', session: 's2', created_at: '2026-12-08T11:01:00Z' },
    ];
    const f = listingFunnel({ property: home({ portal_stats: [{ semana: '2026-12-07', fuente: 'idealista', visitas: 200, contactos: 1 }] }), records, events, now });
    const idealista = f.sources.find((s) => s.source === 'idealista')!;
    expect(idealista).toMatchObject({ visitas: 201, solicitudes: 3, telefonos: 1, citas: 1, ofertas: 1 });
    expect(f.sources.find((s) => s.source === 'web')).toMatchObject({ visitas: 1, telefonos: 1 });
    expect(f.sources.find((s) => s.source === 'redes')).toMatchObject({ solicitudes: 1, telefonos: 1 });
    expect(f.totals).toEqual({ visitas: 202, solicitudes: 4, telefonos: 3, citas: 1, ofertas: 1 });
    expect(f.weeks.at(-1)).toEqual({ semana: '2026-12-07', visitas: 202, solicitudes: 4 });
    expect(f.weeks).toHaveLength(6);
  });

  it('warns about many views and few contacts, and about a drop', () => {
    const f = listingFunnel({ property: home({ portal_stats: [
      { semana: '2026-11-30', fuente: 'idealista', visitas: 400, contactos: 1 },
      { semana: '2026-12-07', fuente: 'idealista', visitas: 100, contactos: 0 },
    ] }), records: [], now });
    const texts = f.alerts.map((a) => a.text).join(' ');
    expect(texts).toMatch(/pocos contactos/);
    expect(texts).toMatch(/caído/);
  });

  it('counts the «Oferta recibida» step when no contact carries an amount', () => {
    const f = listingFunnel({ property: home({ venta_pasos: { oferta_recibida: '2026-12-01' } }), records: [contact('a', 'fotocasa')], now });
    expect(f.totals.ofertas).toBe(1);
  });
});
