// Utilidades de prueba: base temporal, usuarios con sesión y reservas precargadas.
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';
import { openDb, type Db } from '../src/db.js';
import { createApp } from '../src/server.js';

export const makeTestApp = () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), 'padel-test-')), 'padel.db');
  const db = openDb(dbPath);
  return { db, dbPath, app: createApp(db) };
};

/** Congela solo Date (no los timers), para no romper Supertest. */
export const setNow = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
};

export const createUserWithSession = (db: Db, email: string) => {
  const now = Date.now();
  const { lastInsertRowid } = db
    .prepare("INSERT INTO users (email, password_hash, created_at) VALUES (?, 'scrypt$00$00', ?)")
    .run(email, now);
  const userId = Number(lastInsertRowid);
  const token = randomBytes(32).toString('hex');
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, last_activity_at) VALUES (?, ?, ?, ?)',
  ).run(createHash('sha256').update(token).digest('hex'), userId, now, now);
  return { userId, cookie: `sid=${token}` };
};

export const insertReservation = (
  db: Db,
  r: { userId: number; courtId: string; date: string; startHour: number; status?: 'vigente' | 'cancelada' },
) => {
  const { lastInsertRowid } = db
    .prepare(
      'INSERT INTO reservations (user_id, court_id, date, start_hour, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(r.userId, r.courtId, r.date, r.startHour, r.status ?? 'vigente', Date.now());
  return Number(lastInsertRowid);
};

export const countReservations = (db: Db) =>
  (db.prepare('SELECT COUNT(*) AS n FROM reservations').get() as { n: number }).n;
