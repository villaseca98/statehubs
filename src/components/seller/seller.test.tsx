import { beforeEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SellerDemo from '@/pages/SellerDemo';

beforeEach(() => localStorage.clear());

it('opens the seller demo on the sale timeline with the next step and the savings', () => {
  render(<MemoryRouter><SellerDemo /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Ático con terraza en Ruzafa' })).toBeTruthy();
  expect(screen.getByText('Tu siguiente paso')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Recibe una oferta por escrito' })).toBeTruthy();
  expect(screen.getByText('18.828 €')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Ya lo he hecho/ }));
  expect(screen.getByRole('heading', { name: 'Acepta una oferta' })).toBeTruthy();
  // No agency tools in particular mode.
  fireEvent.click(screen.getAllByRole('button', { name: /Interesados/ })[0]);
  expect(screen.getByText('Marta Llorens')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Matcher/ })).toBeNull();
});
