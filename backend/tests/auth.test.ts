import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTestApp, setNow } from './helpers.js';

let ctx: ReturnType<typeof makeTestApp>;

beforeEach(() => {
  setNow('2026-12-20T15:00:00Z');
  ctx = makeTestApp();
});
afterEach(() => vi.useRealTimers());

const register = (email: string, password = 'secreta123') =>
  request(ctx.app).post('/api/auth/register').send({ email, password });
const login = (email: string, password: string) =>
  request(ctx.app).post('/api/auth/login').send({ email, password });
const cookieOf = (res: request.Response) => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((c) => c.startsWith('sid='))?.split(';')[0] ?? '';
};
const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));
const MIN = 60 * 1000;

describe('registro (FR-001, FR-002, FR-005)', () => {
  it('crea la cuenta, inicia sesión y no guarda la contraseña en texto plano', async () => {
    const res = await register('Ana@Correo.com ');
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('ana@correo.com');
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^sid=/);
    expect(res.headers['set-cookie']![0]).toMatch(/HttpOnly/i);

    const me = await request(ctx.app).get('/api/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ana@correo.com');

    const row = ctx.db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).not.toContain('secreta123');
    expect(row.password_hash).toMatch(/^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  });

  it('rechaza un correo ya registrado sin distinguir mayúsculas', async () => {
    await register('ana@correo.com');
    const res = await register('ANA@correo.com');
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'EMAIL_TAKEN', message: 'Este correo ya está registrado' });
  });

  it('rechaza correo inválido y contraseña corta', async () => {
    expect((await register('no-es-correo')).body.error.code).toBe('INVALID_EMAIL');
    const weak = await register('b@correo.com', '1234567');
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('WEAK_PASSWORD');
  });
});

describe('inicio de sesión (FR-003, FR-004)', () => {
  beforeEach(async () => {
    await register('ana@correo.com');
  });

  it('entra con credenciales correctas (sin distinguir mayúsculas en el correo)', async () => {
    const res = await login('ANA@correo.com', 'secreta123');
    expect(res.status).toBe(200);
    expect(cookieOf(res)).toMatch(/^sid=/);
  });

  it('responde el mismo mensaje genérico para contraseña incorrecta y correo inexistente', async () => {
    const wrong = await login('ana@correo.com', 'otraclave');
    const missing = await login('nadie@correo.com', 'otraclave');
    for (const res of [wrong, missing]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Correo o contraseña incorrectos' });
    }
  });
});

describe('bloqueo por intentos fallidos (FR-004a)', () => {
  const failFive = async (email: string) => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await login(email, 'malaclave')).status);
    return statuses;
  };

  beforeEach(async () => {
    await register('ana@correo.com');
  });

  it('bloquea 15 minutos tras 5 fallos, aunque la contraseña sea correcta', async () => {
    expect(await failFive('ana@correo.com')).toEqual([401, 401, 401, 401, 429]);
    const locked = await login('ana@correo.com', 'secreta123');
    expect(locked.status).toBe(429);
    expect(locked.body.error).toEqual({
      code: 'TOO_MANY_ATTEMPTS',
      message: 'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.',
    });

    advance(14 * MIN);
    expect((await login('ana@correo.com', 'secreta123')).status).toBe(429);
    advance(1 * MIN);
    expect((await login('ana@correo.com', 'secreta123')).status).toBe(200);
  });

  it('se comporta igual con un correo no registrado', async () => {
    expect(await failFive('nadie@correo.com')).toEqual([401, 401, 401, 401, 429]);
    expect((await login('nadie@correo.com', 'loquesea1')).status).toBe(429);
  });

  it('un inicio exitoso reinicia el contador', async () => {
    for (let i = 0; i < 4; i++) await login('ana@correo.com', 'malaclave');
    expect((await login('ana@correo.com', 'secreta123')).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await login('ana@correo.com', 'malaclave')).status).toBe(401);
  });

  it('una sesión abierta antes del bloqueo sigue funcionando', async () => {
    const cookie = cookieOf(await login('ana@correo.com', 'secreta123'));
    await failFive('ana@correo.com');
    expect((await request(ctx.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
  });

  it('borra los bloqueos vencidos', async () => {
    await failFive('nadie@correo.com');
    advance(16 * MIN);
    await login('otro@correo.com', 'malaclave');
    const rows = ctx.db.prepare('SELECT email FROM login_attempts').all() as { email: string }[];
    expect(rows.map((r) => r.email)).toEqual(['otro@correo.com']);
  });
});

describe('sesión (FR-006, FR-006a)', () => {
  let cookie: string;
  beforeEach(async () => {
    cookie = cookieOf(await register('ana@correo.com'));
  });

  it('cerrar sesión invalida la cookie; sin cookie también responde 204', async () => {
    const out = await request(ctx.app).post('/api/auth/logout').set('Cookie', cookie).send({});
    expect(out.status).toBe(204);
    expect((await request(ctx.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(ctx.app).post('/api/auth/logout').send({})).status).toBe(204);
  });

  it('expira tras 2 h de inactividad y la actividad renueva el plazo', async () => {
    advance(119 * MIN);
    expect((await request(ctx.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
    advance(119 * MIN);
    expect((await request(ctx.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
    advance(120 * MIN);
    const expired = await request(ctx.app).get('/api/auth/me').set('Cookie', cookie);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('sin cookie, los endpoints protegidos responden 401', async () => {
    const res = await request(ctx.app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});
