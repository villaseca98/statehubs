import { beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AppRecord } from '@shared/blueprint/types';
import { parseTour, TOUR_KEY } from '@shared/blueprint/tour';
import { doorAngle, SAMPLE_ROOMS } from '@/lib/tour/samplePanorama';
import { DEMO_ROOMS, demoReply } from '@/lib/tour/tourApi';
import PublicTour from '@/pages/PublicTour';
import OwnerPortal from '@/pages/OwnerPortal';
import { PropertyTourTab } from './PropertyTourTab';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
const at = (path: string, el: JSX.Element, route: string) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={el} /></Routes></MemoryRouter>);

it('places sample doors where the painted doors are', () => {
  expect(doorAngle(SAMPLE_ROOMS.salon, 'N', 0)).toEqual({ yaw: 0, pitch: -14 });
  expect(doorAngle(SAMPLE_ROOMS.salon, 'E', 0).yaw).toBe(90);
  expect(doorAngle(SAMPLE_ROOMS.salon, 'S', 0).yaw).toBe(180);
  // The demo tour survives the same sanitising as a stored tour.
  expect(parseTour({ v: 1, rooms: DEMO_ROOMS, published: true }).rooms.map((r) => r.doors.length)).toEqual(DEMO_ROOMS.map((r) => r.doors.length));
});

it('answers the demo assistant from the listing facts', () => {
  expect(demoReply([{ role: 'user', content: '¿Cuánto es la comunidad?' }]).reply).toContain('65 €');
  expect(demoReply([{ role: 'user', content: 'Soy Ana, mi teléfono 600 112 233' }]).booked).toBeTruthy();
});

it('opens the public demo tour, walks to another room and books a viewing', async () => {
  at('/v/demo', <PublicTour />, '/v/:token');
  expect(await screen.findByRole('heading', { name: 'Ático con terraza en Ruzafa' })).toBeTruthy();
  const rooms = screen.getByRole('navigation', { name: 'Rooms' });
  fireEvent.click(within(rooms, 'Cocina'));
  await waitFor(() => expect(screen.getAllByText('Reformada en 2023, electrodomésticos incluidos.').length).toBeGreaterThan(0));
  fireEvent.click(screen.getAllByRole('button', { name: 'Book a viewing' })[0]);
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(dialog.querySelectorAll('button[aria-pressed]')[0]);
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '600112233' } });
  fireEvent.click(screen.getByRole('button', { name: 'Book viewing' }));
  expect(await screen.findByText(/Your viewing is requested/)).toBeTruthy();
});

it('shows the owner demo report without buyer personal data', async () => {
  at('/p/demo', <OwnerPortal />, '/p/:token');
  expect(await screen.findByText('Weekly report for the owner')).toBeTruthy();
  expect(screen.getByText('Virtual visits')).toBeTruthy();
  expect(screen.getByText('Where buyers spend their time')).toBeTruthy();
  expect(screen.queryByText(/600/)).toBeNull();
});

it('designs a tour from the sample flat and saves it to the property', async () => {
  const onUpdate = vi.fn();
  const property: AppRecord = { id: 'p1', entity: 'inmueble', data: { titulo: 'Piso' } };
  render(<PropertyTourTab property={property} records={[property]} appId="local-1" readOnly={false} onUpdate={onUpdate} />);
  fireEvent.click(screen.getByRole('button', { name: 'Use a sample flat' }));
  await act(async () => { await Promise.resolve(); });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  const saved = onUpdate.mock.calls[0][1][TOUR_KEY];
  expect(parseTour(saved).rooms).toHaveLength(5);
  expect(parseTour(saved).published).toBe(false);
  // Without a server it explains publishing needs an account instead of offering it.
  expect(screen.queryByRole('button', { name: 'Publish tour' })).toBeNull();
  expect(screen.getByText(/Publishing needs a StateHubs account/)).toBeTruthy();
});

function within(root: HTMLElement, name: string) {
  const b = [...root.querySelectorAll('button')].find((x) => x.textContent === name);
  if (!b) throw new Error(`no ${name}`);
  return b;
}
