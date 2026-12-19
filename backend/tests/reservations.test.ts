import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countReservations, createUserWithSession, insertReservation, makeTestApp, setNow } from './helpers.js';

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

const reserve = (cookie: string, body: Record<string, unknown>) =>
  request(ctx.app).post('/api/reservations').set('Cookie', cookie).send(body);

describe('POST /api/reservations (US3)', () => {
  it('crea la reserva y el bloque queda reservado para todos (US3-1)', async () => {
    const res = await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    expect(res.status).toBe(201);
    expect(res.body.reservation).toMatchObject({
      courtId: 'belen', courtName: 'Cancha Belén', date: TOMORROW, startHour: 14, label: '14:00–15:00',
    });
    const grid = await request(ctx.app)
      .get('/api/courts/belen/availability').query({ date: TOMORROW }).set('Cookie', beto.cookie);
    expect(grid.body.blocks.find((b: { startHour: number }) => b.startHour === 14)).toMatchObject({
      status: 'reservado',
      selectable: false,
    });
  });

  it('rechaza el mismo bloque para otro usuario con SLOT_TAKEN (FR-016)', async () => {
    await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    const res = await reserve(beto.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'SLOT_TAKEN', message: 'La cancha ya fue reservada en este horario' });
  });

  it('el doble envío del mismo usuario se rechaza por colisión, no por solapamiento (R2)', async () => {
    const body = { courtId: 'belen', date: TOMORROW, startHour: 14 };
    const [a, b] = await Promise.all([reserve(ana.cookie, body), reserve(ana.cookie, body)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect([a, b].find((r) => r.status === 409)!.body.error.code).toBe('SLOT_TAKEN');
    expect(countReservations(ctx.db)).toBe(1);
  });

  it('permite 2 horas seguidas en la misma cancha (US3-7)', async () => {
    expect((await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 14 })).status).toBe(201);
    expect((await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 15 })).status).toBe(201);
  });

  it('rechaza la misma hora en otra cancha con USER_OVERLAP (FR-027)', async () => {
    await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 14 });
    const res = await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'USER_OVERLAP', message: 'Ya tienes una reserva en este horario' });
  });

  it('rechaza una tercera reserva activa con MAX_ACTIVE (FR-018)', async () => {
    await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 8 });
    await reserve(ana.cookie, { courtId: 'robledo', date: '2026-12-23', startHour: 20 });
    const res = await reserve(ana.cookie, { courtId: 'belen', date: '2026-12-24', startHour: 10 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MAX_ACTIVE');
    expect(res.body.error.message).toBe(
      'Ya tienes 2 reservas activas, el máximo permitido. Cancela una o espera a que termine para hacer otra.',
    );
  });

  it('una reserva en curso cuenta como activa; al terminar libera el cupo', async () => {
    insertReservation(ctx.db, { userId: ana.userId, courtId: 'laureles', date: TODAY, startHour: 14 }); // en curso
    await reserve(ana.cookie, { courtId: 'robledo', date: TOMORROW, startHour: 9 });
    expect((await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 11 })).body.error.code).toBe('MAX_ACTIVE');
    vi.setSystemTime(new Date('2026-12-20T20:00:00Z')); // 15:00, terminó la de las 14:00
    expect((await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 11 })).status).toBe(201);
  });

  it('una reserva cancelada no cuenta como activa (FR-025)', async () => {
    insertReservation(ctx.db, { userId: ana.userId, courtId: 'laureles', date: TOMORROW, startHour: 8, status: 'cancelada' });
    insertReservation(ctx.db, { userId: ana.userId, courtId: 'laureles', date: TOMORROW, startHour: 9, status: 'cancelada' });
    expect((await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 8 })).status).toBe(201);
    expect((await reserve(ana.cookie, { courtId: 'laureles', date: TOMORROW, startHour: 9 })).status).toBe(201);
  });

  it('rechaza un bloque que ya inició (FR-017)', async () => {
    const res = await reserve(ana.cookie, { courtId: 'belen', date: TODAY, startHour: 14 });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: 'PAST_SLOT', message: 'No puedes reservar en un horario que ya pasó' });
    expect((await reserve(ana.cookie, { courtId: 'belen', date: TODAY, startHour: 15 })).status).toBe(201);
  });

  it('rechaza bloques fuera del horario de atención 06:00–21:00 (FR-028)', async () => {
    for (const startHour of [0, 5, 21, 23]) {
      const res = await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour });
      expect(res.status, String(startHour)).toBe(400);
      expect(res.body.error).toEqual({
        code: 'OUTSIDE_HOURS',
        message: 'Solo puedes reservar entre las 06:00 y las 21:00.',
      });
    }
    expect(countReservations(ctx.db)).toBe(0);
    expect((await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 6 })).status).toBe(201);
    expect((await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 20 })).status).toBe(201);
  });

  it('rechaza fechas fuera de la ventana (FR-026)', async () => {
    const res = await reserve(ana.cookie, { courtId: 'belen', date: '2026-12-27', startHour: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OUT_OF_WINDOW');
  });

  it('rechaza peticiones inválidas (FR-014, Principio I)', async () => {
    const bad = [
      { courtId: 'padel-x', date: TOMORROW, startHour: 10 },
      { courtId: 'belen', date: TOMORROW, startHour: 14.5 },
      { courtId: 'belen', date: TOMORROW, startHour: '14' },
      { courtId: 'belen', date: TOMORROW, startHour: 24 },
      { courtId: 'belen', date: '2026-13-01', startHour: 10 },
      {},
    ];
    for (const body of bad) {
      const res = await reserve(ana.cookie, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe('INVALID_REQUEST');
    }
  });

  it('exige sesión (FR-006)', async () => {
    const res = await request(ctx.app).post('/api/reservations').send({ courtId: 'belen', date: TOMORROW, startHour: 10 });
    expect(res.status).toBe(401);
  });

  it('ningún rechazo altera los datos (SC-005)', async () => {
    await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    await reserve(ana.cookie, { courtId: 'belen', date: TOMORROW, startHour: 15 });
    const before = countReservations(ctx.db);
    await reserve(beto.cookie, { courtId: 'belen', date: TOMORROW, startHour: 14 });
    await reserve(ana.cookie, { courtId: 'robledo', date: TOMORROW, startHour: 16 });
    await reserve(beto.cookie, { courtId: 'belen', date: TODAY, startHour: 10 });
    await reserve(beto.cookie, { courtId: 'padel-x', date: TOMORROW, startHour: 10 });
    await request(ctx.app).post('/api/reservations').send({ courtId: 'belen', date: TOMORROW, startHour: 10 });
    expect(countReservations(ctx.db)).toBe(before);
  });
});
