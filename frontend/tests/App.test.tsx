// Regresión: sin sesión se debe poder llegar a /registro y crear una cuenta.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let calls: string[];

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === '/api/auth/me') return json(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } });
      if (url === '/api/auth/register') return json(201, { user: { id: 1, email: 'ana@correo.com' } });
      if (url === '/api/courts') return json(200, { courts: [{ id: 'belen', name: 'Cancha Belén' }] });
      return json(404, {});
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const fillAndSubmit = async () => {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Correo electrónico'), 'ana@correo.com');
  await user.type(screen.getByLabelText(/Contraseña/), 'secreta123');
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  expect(await screen.findByRole('heading', { name: 'Canchas' })).toBeTruthy();
  expect(window.location.pathname).toBe('/canchas');
};

describe('App sin sesión', () => {
  it('desde /login, "Crear cuenta" lleva al registro y crea la cuenta', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Crear cuenta' }));
    expect(window.location.pathname).toBe('/registro');
    expect(await screen.findByRole('heading', { name: 'Crear cuenta' })).toBeTruthy();
    await fillAndSubmit();
  });

  it('abrir /registro directamente no redirige a /login', async () => {
    window.history.pushState({}, '', '/registro');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Crear cuenta' })).toBeTruthy();
    expect(window.location.pathname).toBe('/registro');
    await fillAndSubmit();
    expect(calls.filter((c) => c === 'GET /api/auth/me')).toHaveLength(1);
  });

  it('una ruta protegida sin sesión redirige a /login', async () => {
    window.history.pushState({}, '', '/mis-reservas');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });
});
