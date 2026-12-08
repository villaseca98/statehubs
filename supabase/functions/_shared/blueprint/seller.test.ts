import { describe, expect, it } from 'vitest';
import type { AppRecord } from './types';
import { agencyFee, composeSeller, isSellerApp, PLANS, saleProgress, savings, STEPS_KEY, ticked, toggleStep } from './seller';
import { validateBlueprint } from './validate';
import { extraModules } from './modules';

const now = new Date('2026-12-08T12:00:00');
const home = (data: Record<string, unknown> = {}): AppRecord => ({ id: 'h', entity: 'inmueble', data: { direccion: 'x', ...data } });

describe('particular mode', () => {
  it('composes a valid seller app that agencies never get as a piece', () => {
    const bp = composeSeller('Mi venta');
    expect(isSellerApp(bp)).toBe(true);
    expect(bp.views.filter((v) => v.type === 'sale')).toHaveLength(1);
    expect(validateBlueprint(bp)).toEqual([]);
    expect(extraModules().some((m) => m.key === 'mi_venta')).toBe(false);
  });

  it('starts at the listing and points to the first missing step', () => {
    const p = saleProgress({ property: home(), records: [], now });
    expect(p.current.key).toBe('anuncio');
    expect(p.next?.key).toBe('datos');
    expect(p.done).toBe(0);
  });

  it('ticks steps from the data and moves to the next stage', () => {
    const property = home({ precio: 300000, metros: 90, habitaciones: 3, certificado: 'c', [STEPS_KEY]: { fotos: '2026-12-01', tour: '2026-12-01', portales: '2026-12-01' } });
    const records: AppRecord[] = [
      property,
      { id: 'c', entity: 'contacto_inmo', data: { nombre: 'Ana' } },
      { id: 'v', entity: 'cita_inmo', data: { inmueble: 'h', cuando: '2026-12-10T10:00' } },
    ];
    const p = saleProgress({ property, records, now });
    expect(p.stages[0].complete).toBe(true);
    expect(p.current.key).toBe('visitas');
    expect(p.next?.key).toBe('visita_hecha');
    expect(p.stages[1].steps.find((s) => s.key === 'interesados')?.automatic).toBe(true);
  });

  it('follows the owner when they tick a later stage by hand', () => {
    const property = home({ [STEPS_KEY]: { nota_simple: '2026-12-02' } });
    expect(saleProgress({ property, records: [property], now }).current.key).toBe('arras');
  });

  it('toggles manual steps and ignores junk in storage', () => {
    const property = home({ [STEPS_KEY]: { portales: '2026-12-01', hack: '2026-12-01', oferta_recibida: 'yesterday' } });
    expect(ticked(property)).toEqual({ portales: '2026-12-01' });
    expect(toggleStep(property, 'portales', '2026-12-08')).toEqual({});
    expect(toggleStep(property, 'firma', '2026-12-08')).toEqual({ portales: '2026-12-01', firma: '2026-12-08' });
  });

  it('compares the agency commission with the flat fee', () => {
    expect(Math.round(agencyFee(300000, 0.04))).toBe(14520);
    expect(savings(300000, 0.04, PLANS[0])).toEqual({ agency: 14520, ours: PLANS[0].fee, saved: 14520 - PLANS[0].fee });
    expect(savings(10000, 0.03, PLANS[1]).saved).toBe(0);
  });
});
