import { describe, expect, it } from 'vitest';
import { cleanHistory, cleanLead, isQualified, leadRecords, MAX_CHARS, systemPrompt, transcript } from './tourAgent';

describe('tour assistant', () => {
  it('keeps history alternating, bounded and ending with the buyer', () => {
    const h = cleanHistory([{ role: 'assistant', content: 'Hola' }, { role: 'user', content: 'a' }, { role: 'user', content: 'b' }, { role: 'assistant', content: 'c' }, { role: 'user', content: 'x'.repeat(5000) }, { foo: 1 }]);
    expect(h.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(h[0].content).toBe('a\nb');
    expect(h[2].content).toHaveLength(MAX_CHARS);
    expect(cleanHistory([{ role: 'user', content: 'q' }, { role: 'assistant', content: 'r' }])).toEqual([]);
    expect(cleanHistory('nope')).toEqual([]);
  });

  it('drops invalid lead data from the model', () => {
    expect(cleanLead({ name: ' Ana <b> ', phone: 'call me', email: 'ANA@X.ES', budget: -3, financing: 'loan', timeline: 'now', sells_first: 'yes' }))
      .toEqual({ name: 'Ana b', email: 'ana@x.es', timeline: 'now' });
    expect(cleanLead({ phone: '+34 600 11 22 33', budget: 350000.4 })).toEqual({ phone: '+34 600 11 22 33', budget: 350000 });
    expect(cleanLead(null)).toEqual({});
  });

  it('qualifies with a budget plus financing or a real timeline', () => {
    expect(isQualified({ budget: 300000 })).toBe(false);
    expect(isQualified({ budget: 300000, financing: 'unknown', timeline: 'browsing' })).toBe(false);
    expect(isQualified({ budget: 300000, financing: 'preapproved' })).toBe(true);
    expect(isQualified({ budget: 300000, timeline: 'three_months' })).toBe(true);
  });

  it('writes CRM records with the app field keys', () => {
    const r = leadRecords({ name: 'Ana', phone: '600112233', budget: 400000, financing: 'cash', wants_call: true }, { propertyId: 'p1', title: 'Ático', now: '2026-12-08T10:00', transcript: 't' });
    expect(r.qualified).toBe(true);
    expect(r.contact).toMatchObject({ nombre: 'Ana', tipo: 'comprador', temperatura: 'caliente', origen: 'web', telefono: '600112233', presupuesto: 400000 });
    expect(r.conversation).toMatchObject({ canal: 'web_chat', estado: 'cualificado', inmueble: 'p1', transcripcion: 't' });
    const cold = leadRecords({}, { propertyId: 'p1', title: 'Ático', now: '', transcript: '' });
    expect(cold.contact.temperatura).toBe('templado');
    expect(cold.conversation.estado).toBe('en_curso');
  });

  it('formats the transcript the inbox reads', () => {
    expect(transcript([{ role: 'user', content: '¿Tiene\ngaraje?' }], 'Sí, una plaza.', '10:05'))
      .toBe('[10:05] Comprador: ¿Tiene garaje?\n[10:05] Asistente: Sí, una plaza.');
  });

  it('grounds the prompt in public facts and free slots only', () => {
    const p = systemPrompt({ facts: { precio: 389000, metros: 92 }, title: 'Ático', agency: 'Casa Sol', agentName: 'Lucía', language: 'es', rooms: [{ id: 's', name: 'Salón', note: 'Sol de mañana' }], currentRoom: 's', slots: ['2026-12-09 10:00'], known: {} });
    expect(p).toContain('Lucía');
    expect(p).toContain('Spanish from Spain');
    expect(p).toContain('"precio":389000');
    expect(p).toContain('about 1312 per month');
    expect(p).toContain('currently looking at: Salón');
    expect(p).toContain('2026-12-09 10:00');
  });
});
