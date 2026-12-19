// SC-007 / Principio V: ningún error expone detalles técnicos.
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/server.js';
import { createUserWithSession, makeTestApp } from './helpers.js';

afterEach(() => vi.restoreAllMocks());

describe('manejo de errores', () => {
  it('una excepción inesperada responde 500 INTERNAL sin stack trace', async () => {
    const { db } = makeTestApp();
    const { cookie } = createUserWithSession(db, 'ana@correo.com');
    db.close(); // fuerza un error interno en la siguiente consulta
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(createApp(db)).get('/api/reservations/mine').set('Cookie', cookie);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL', message: 'Ocurrió un error inesperado. Intenta de nuevo más tarde.' },
    });
    expect(res.text).not.toMatch(/stack|\s+at\s|TypeError|database|sqlite|\.ts\b/i);
    expect(spy).toHaveBeenCalled(); // el detalle queda solo en el log del servidor
  });

  it('JSON mal formado y POST sin JSON responden 400 INVALID_REQUEST', async () => {
    const { app } = makeTestApp();
    const malformed = await request(app)
      .post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_REQUEST');

    const form = await request(app).post('/api/auth/login').type('form').send({ email: 'a@b.co', password: 'x' });
    expect(form.status).toBe(400);
    expect(form.body.error.code).toBe('INVALID_REQUEST');
  });

  it('una ruta /api desconocida responde con el formato de error', async () => {
    const res = await request(makeTestApp().app).get('/api/no-existe');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });
});
