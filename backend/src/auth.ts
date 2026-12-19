// Autenticación: contraseñas (scrypt), sesiones en SQLite y bloqueo por intentos fallidos.
// Ver research R4, R5, R6 y data-model.md (users, sessions, login_attempts).
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import type { Db } from './db.js';
import { AppError } from './errors.js';
import { parseEmail, parsePassword } from './validation.js';

const scrypt = promisify(scryptCb) as (pwd: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export const SESSION_COOKIE = 'sid';
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // FR-006a
export const MAX_FAILED_ATTEMPTS = 5; // FR-004a
export const LOCK_MS = 15 * 60 * 1000; // FR-004a

export interface SessionUser {
  id: number;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

// ---------- Contraseñas (research R4) ----------

const KEY_LEN = 64;
const DUMMY_SALT = Buffer.alloc(16, 7);

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LEN);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
};

export const verifyPassword = async (password: string, stored: string) => {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== KEY_LEN) {
    await scrypt(password, DUMMY_SALT, KEY_LEN);
    return false;
  }
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), KEY_LEN);
  return timingSafeEqual(actual, expected);
};

const isUniqueViolation = (err: unknown) =>
  (err as { code?: string })?.code === 'SQLITE_CONSTRAINT_UNIQUE';

// ---------- Registro ----------

export const registerUser = async (db: Db, rawEmail: unknown, rawPassword: unknown): Promise<SessionUser> => {
  const email = parseEmail(rawEmail);
  const password = parsePassword(rawPassword);
  const passwordHash = await hashPassword(password);
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)')
      .run(email, passwordHash, Date.now());
    return { id: Number(lastInsertRowid), email };
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError('EMAIL_TAKEN');
    throw err;
  }
};

// ---------- Inicio de sesión con bloqueo (research R6) ----------

export const loginUser = async (db: Db, rawEmail: unknown, rawPassword: unknown): Promise<SessionUser> => {
  if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
    throw new AppError('INVALID_CREDENTIALS');
  }
  const email = rawEmail.trim().toLowerCase();
  const now = Date.now();

  // Limpieza: un bloqueo vencido equivale a contador en cero (FR-004a).
  db.prepare('DELETE FROM login_attempts WHERE locked_until IS NOT NULL AND locked_until <= ?').run(now);

  const attempt = db
    .prepare('SELECT failed_count AS failedCount, locked_until AS lockedUntil FROM login_attempts WHERE email = ?')
    .get(email) as { failedCount: number; lockedUntil: number | null } | undefined;
  if (attempt?.lockedUntil && attempt.lockedUntil > now) throw new AppError('TOO_MANY_ATTEMPTS');

  const user = db.prepare('SELECT id, email, password_hash AS passwordHash FROM users WHERE email = ?').get(email) as
    | { id: number; email: string; passwordHash: string }
    | undefined;

  // Para un correo inexistente se calcula igual un hash, así el tiempo no revela si existe.
  const ok = user
    ? await verifyPassword(rawPassword, user.passwordHash)
    : (await scrypt(rawPassword, DUMMY_SALT, KEY_LEN), false);

  if (ok && user) {
    db.prepare('DELETE FROM login_attempts WHERE email = ?').run(email);
    return { id: user.id, email: user.email };
  }

  const row = db
    .prepare(
      `INSERT INTO login_attempts (email, failed_count) VALUES (?, 1)
       ON CONFLICT(email) DO UPDATE SET failed_count = failed_count + 1
       RETURNING failed_count AS failedCount`,
    )
    .get(email) as { failedCount: number };
  if (row.failedCount >= MAX_FAILED_ATTEMPTS) {
    db.prepare('UPDATE login_attempts SET locked_until = ? WHERE email = ?').run(Date.now() + LOCK_MS, email);
    throw new AppError('TOO_MANY_ATTEMPTS');
  }
  throw new AppError('INVALID_CREDENTIALS');
};

// ---------- Sesiones ----------

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const parseCookies = (header: string | undefined): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const raw = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
};

export const createSession = (db: Db, userId: number, res: Response) => {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, last_activity_at) VALUES (?, ?, ?, ?)',
  ).run(sha256(token), userId, now, now);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  });
};

export const destroySession = (db: Db, req: Request, res: Response) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
};

export const requireSession = (db: Db) => (req: Request, _res: Response, next: NextFunction) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) throw new AppError('UNAUTHENTICATED');
  const tokenHash = sha256(token);
  const row = db
    .prepare(
      `SELECT s.last_activity_at AS lastActivityAt, u.id AS id, u.email AS email
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as { lastActivityAt: number; id: number; email: string } | undefined;
  if (!row) throw new AppError('UNAUTHENTICATED');
  const now = Date.now();
  if (now - row.lastActivityAt >= SESSION_IDLE_MS) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    throw new AppError('UNAUTHENTICATED');
  }
  db.prepare('UPDATE sessions SET last_activity_at = ? WHERE token_hash = ?').run(now, tokenHash);
  req.user = { id: row.id, email: row.email };
  next();
};
