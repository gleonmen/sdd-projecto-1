import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUserWithSession, insertReservation, makeTestApp, setNow } from './helpers.js';

let ctx: ReturnType<typeof makeTestApp>;
let ana: ReturnType<typeof createUserWithSession>;
let beto: ReturnType<typeof createUserWithSession>;

const TODAY = '2026-12-20';
const TOMORROW = '2026-12-21';

beforeEach(() => {
  setNow('2026-12-20T19:20:00Z'); // 14:20 en Bogotá
  ctx = makeTestApp();
  ana = createUserWithSession(ctx.db, 'ana@correo.com');
  beto = createUserWithSession(ctx.db, 'beto@correo.com');
});
afterEach(() => vi.useRealTimers());

const mine = (cookie = ana.cookie) => request(ctx.app).get('/api/reservations/mine').set('Cookie', cookie);
const cancel = (id: number | string, cookie = ana.cookie) =>
  request(ctx.app).delete(`/api/reservations/${id}`).set('Cookie', cookie);
const statusOf = (id: number) =>
  (ctx.db.prepare('SELECT status FROM reservations WHERE id = ?').get(id) as { status: string }).status;

describe('GET /api/reservations/mine (FR-021, FR-022, FR-025)', () => {
  it('separa próximas (asc, incluye en curso) e historial (desc); oculta canceladas y ajenas', async () => {
    const enCurso = insertReservation(ctx.db, { userId: ana.userId, courtId: 'laureles', date: TODAY, startHour: 14 });
    const futura = insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 9 });
    const pasada1 = insertReservation(ctx.db, { userId: ana.userId, courtId: 'robledo', date: '2026-12-15', startHour: 9 });
    const pasada2 = insertReservation(ctx.db, { userId: ana.userId, courtId: 'envigado', date: TODAY, startHour: 8 });
    insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 20, status: 'cancelada' });
    insertReservation(ctx.db, { userId: beto.userId, courtId: 'el-poblado', date: TOMORROW, startHour: 10 });

    const res = await mine();
    expect(res.status).toBe(200);
    expect(res.body.upcoming.map((r: { id: number }) => r.id)).toEqual([enCurso, futura]);
    expect(res.body.history.map((r: { id: number }) => r.id)).toEqual([pasada2, pasada1]);
    expect(res.body.upcoming[0]).toMatchObject({ courtName: 'Cancha Laureles', label: '14:00–15:00', cancellable: false });
    expect(res.body.upcoming[1]).toEqual({
      id: futura, courtId: 'belen', courtName: 'Cancha Belén', date: TOMORROW, startHour: 9, label: '09:00–10:00', cancellable: true,
    });
    expect(res.body.history.every((r: { cancellable: boolean }) => !r.cancellable)).toBe(true);
  });

  it('un usuario sin reservas recibe listas vacías', async () => {
    expect((await mine()).body).toEqual({ upcoming: [], history: [] });
  });

  it('exige sesión', async () => {
    expect((await request(ctx.app).get('/api/reservations/mine')).status).toBe(401);
  });
});

describe('DELETE /api/reservations/:id (FR-007, FR-023, FR-024)', () => {
  it('cancela una futura propia: libera el bloque y el cupo', async () => {
    const a = insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 9 });
    insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 10 });

    expect((await cancel(a)).status).toBe(204);
    expect(statusOf(a)).toBe('cancelada');
    expect((await mine()).body.upcoming).toHaveLength(1);

    const grid = await request(ctx.app)
      .get('/api/courts/belen/availability').query({ date: TOMORROW }).set('Cookie', beto.cookie);
    expect(grid.body.blocks[9].status).toBe('disponible');

    const again = await request(ctx.app)
      .post('/api/reservations').set('Cookie', ana.cookie).send({ courtId: 'robledo', date: TOMORROW, startHour: 12 });
    expect(again.status).toBe(201);
  });

  it('una reserva ajena, inexistente o ya cancelada responde 404 sin cambios', async () => {
    const deBeto = insertReservation(ctx.db, { userId: beto.userId, courtId: 'belen', date: TOMORROW, startHour: 9 });
    const cancelada = insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 11, status: 'cancelada' });
    for (const id of [deBeto, 99999, cancelada]) {
      const res = await cancel(id);
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'RESERVATION_NOT_FOUND', message: 'No encontramos esa reserva.' });
    }
    expect(statusOf(deBeto)).toBe('vigente');
  });

  it('una reserva ya iniciada responde 409 ALREADY_STARTED', async () => {
    const enCurso = insertReservation(ctx.db, { userId: ana.userId, courtId: 'laureles', date: TODAY, startHour: 14 });
    const res = await cancel(enCurso);
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'ALREADY_STARTED', message: 'Esta reserva ya inició y no puede cancelarse' });
    expect(statusOf(enCurso)).toBe('vigente');
  });

  it('valida el id y exige sesión', async () => {
    expect((await cancel('abc')).body.error.code).toBe('INVALID_REQUEST');
    const id = insertReservation(ctx.db, { userId: ana.userId, courtId: 'belen', date: TOMORROW, startHour: 9 });
    expect((await request(ctx.app).delete(`/api/reservations/${id}`)).status).toBe(401);
    expect(statusOf(id)).toBe('vigente');
  });
});
