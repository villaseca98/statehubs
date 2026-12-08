// The demo of particular mode: one flat for sale in Valencia, a few buyers
// who asked from different portals, one viewing done and one coming. Every
// record is marked as an example.
import type { AppRecord } from '@shared/blueprint/types';
import { DEMO_ROOMS } from '@/lib/tour/tourApi';

const day = (offset: number, time?: string) => {
  const d = new Date(); d.setDate(d.getDate() + offset);
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return time ? `${ymd}T${time}` : ymd;
};

export function sellerSamples(): AppRecord[] {
  const home = 'demo-casa';
  const people: [string, string, string, string, string, number][] = [
    ['c1', 'Marta Llorens', '+34 611 204 118', 'idealista', 'caliente', 380000],
    ['c2', 'Javier Ortega', '+34 622 845 300', 'fotocasa', 'templado', 350000],
    ['c3', 'Lucía y Pablo', '+34 633 910 427', 'web', 'caliente', 395000],
    ['c4', 'Ahmed Benali', '+34 644 127 905', 'idealista', 'frio', 300000],
  ];
  return [
    { id: home, entity: 'inmueble', is_sample: true, data: {
      titulo: 'Ático con terraza en Ruzafa', direccion: 'C/ Sueca 41, 6.º (privado)', tipo: 'atico', operacion: 'venta', estado: 'disponible', precio: 389000, moneda: 'EUR',
      metros: 92, habitaciones: 2, banos: 1, zona: 'Ruzafa, Valencia', certificado: 'c',
      descripcion: 'Ático luminoso con terraza de 14 m² y vistas despejadas, cocina reformada en 2023 y orientación sur.',
      statehubs_tour: { v: 1, rooms: DEMO_ROOMS, start: 'salon', published: false, agentName: 'Lucía' },
      venta_pasos: { fotos: day(-14), tour: day(-13), portales: day(-12) },
    } },
    ...people.map(([id, nombre, telefono, origen, temperatura, presupuesto]) => ({ id, entity: 'contacto_inmo', is_sample: true, data: {
      nombre, telefono, origen, temperatura, presupuesto, moneda: 'EUR', tipo: 'comprador', alta: day(-10 + Number(id.slice(1))),
      proxima_accion: temperatura === 'caliente' ? 'Llamar para la segunda visita' : 'Esperar respuesta',
    } })),
    ...people.map(([id, nombre], i) => ({ id: `conv-${id}`, entity: 'conversacion', is_sample: true, data: {
      usuario: nombre, nombre, contacto: id, inmueble: home, canal: i === 2 ? 'web_chat' : 'instagram', estado: i === 3 ? 'descartado' : i === 0 ? 'agendado' : 'cualificado', interes: 'comprar',
      transcripcion: `[10:0${i}] ${nombre}: Hola, ¿sigue disponible el ático?\n[10:0${i}] Asistente: Sí. ¿Quieres verlo esta semana?`, ultima_actividad: day(-i, '10:00'),
    } })),
    { id: 'v1', entity: 'cita_inmo', is_sample: true, data: { titulo: 'Visita · Marta Llorens', tipo: 'visita', cuando: day(-3, '18:00'), contacto: 'c1', inmueble: home, resultado: 'interesa' } },
    { id: 'v2', entity: 'cita_inmo', is_sample: true, data: { titulo: 'Visita · Lucía y Pablo', tipo: 'visita', cuando: day(2, '12:00'), contacto: 'c3', inmueble: home, resultado: 'pendiente' } },
  ];
}
