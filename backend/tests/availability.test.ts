import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithSession, insertReservation, makeTestApp, setNow } from './helpers.js';

let ctx: ReturnType<typeof makeTestApp>;
let ana: ReturnType<typeof createUserWithSession>;
let beto: ReturnType<typeof createUserWithSession>;

const TODAY = '2026-12-20';

beforeEach(() => {
  setNow('2026-12-20T19:20:00Z'); // 14:20 en Bogotá
  ctx = makeTestApp();
  ana = createUserWithSession(ctx.db, 'ana@correo.com');
  beto = createUserWithSession(ctx.db, 'beto@correo.com');
});
afterEach(() => vi.useRealTimers());

const availability = (courtId: string, date: string, cookie = ana.cookie) =>
  request(ctx.app).get(`/api/courts/${courtId}/availability`).query({ date }).set('Cookie', cookie);

describe('GET /api/courts (público)', () => {
  it('lista exactamente las 5 canchas', async () => {
    const res = await request(ctx.app).get('/api/courts');
    expect(res.status).toBe(200);
    expect(res.body.courts.map((c: { name: string }) => c.name)).toEqual([
      'Cancha Laureles', 'Cancha El Poblado', 'Cancha Belén', 'Cancha Robledo', 'Cancha Envigado',
    ]);
  });
});

describe('GET /api/courts/:courtId/availability (US2)', () => {
  it('devuelve 24 bloques ordenados con sus etiquetas (FR-010)', async () => {
    const res = await availability('belen', '2026-12-21');
    expect(res.status).toBe(200);
    expect(res.body.court).toEqual({ id: 'belen', name: 'Cancha Belén' });
    expect(res.body.date).toBe('2026-12-21');
    expect(res.body.blocks).toHaveLength(24);
    expect(res.body.blocks.map((b: { startHour: number }) => b.startHour)).toEqual([...Array(24).keys()]);
    expect(res.body.blocks[0].label).toBe('00:00–01:00');
    expect(res.body.blocks[23].label).toBe('23:00–24:00');
    expect(res.body.blocks.every((b: { status: string; selectable: boolean }) => b.status === 'disponible' && b.selectable)).toBe(true);
  });

  it('marca como reservado un bloque de otro usuario sin revelar quién (FR-011, FR-012)', async () => {
    insertReservation(ctx.db, { userId: beto.userId, courtId: 'belen', date: '2026-12-21', startHour: 18 });
    const res = await availability('belen', '2026-12-21');
    expect(res.body.blocks[18]).toEqual({ startHour: 18, label: '18:00–19:00', status: 'reservado', selectable: false });
    expect(JSON.stringify(res.body)).not.toMatch(/beto|userId|user_id|email/);
  });

  it('una reserva cancelada no ocupa el bloque; otra cancha no afecta', async () => {
    insertReservation(ctx.db, { userId: beto.userId, courtId: 'belen', date: '2026-12-21', startHour: 18, status: 'cancelada' });
    insertReservation(ctx.db, { userId: beto.userId, courtId: 'robledo', date: '2026-12-21', startHour: 19 });
    const res = await availability('belen', '2026-12-21');
    expect(res.body.blocks[18].status).toBe('disponible');
    expect(res.body.blocks[19].status).toBe('disponible');
  });

  it('hoy a las 14:20 los bloques 0–14 no son seleccionables (FR-011)', async () => {
    const res = await availability('laureles', TODAY);
    const selectable = res.body.blocks.map((b: { selectable: boolean }) => b.selectable);
    expect(selectable.slice(0, 15).every((s: boolean) => !s)).toBe(true);
    expect(selectable.slice(15).every(Boolean)).toBe(true);
    expect(res.body.blocks[10].status).toBe('disponible');
  });

  it('rechaza fechas fuera de la ventana de 7 días (FR-026)', async () => {
    for (const date of ['2026-12-27', '2026-12-19']) {
      const res = await availability('belen', date);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('OUT_OF_WINDOW');
    }
    expect((await availability('belen', '2026-12-26')).status).toBe(200);
  });

  it('rechaza cancha desconocida y fecha mal formada (Principio I)', async () => {
    expect((await availability('padel-x', '2026-12-21')).body.error.code).toBe('INVALID_REQUEST');
    expect((await availability('belen', '21/12/2026')).body.error.code).toBe('INVALID_REQUEST');
    expect((await availability('belen', '2026-02-30')).status).toBe(400);
  });

  it('exige sesión (FR-006)', async () => {
    const res = await request(ctx.app).get('/api/courts/belen/availability').query({ date: '2026-12-21' });
    expect(res.status).toBe(401);
  });

  it('responde en menos de 2 s con reservas precargadas (SC-003)', async () => {
    for (const h of [16, 17, 18, 20, 22]) {
      insertReservation(ctx.db, { userId: beto.userId, courtId: 'envigado', date: TODAY, startHour: h });
    }
    const t0 = performance.now();
    const res = await availability('envigado', TODAY);
    expect(res.status).toBe(200);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});
