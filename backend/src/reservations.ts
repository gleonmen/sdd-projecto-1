// Reservas: creación atómica sin colisiones (Principio II), "Mis Reservas" y cancelación.
// Ver research R1/R2 y data-model.md (reservations).
import { courtName, type CourtId } from './courts.js';
import type { Db } from './db.js';
import { appError } from './errors.js';
import { blockEndUtc, blockLabel, hasStarted, isInWindow, isOpenHour } from './time.js';
import { parseCourtId, parseDate, parseStartHour } from './validation.js';

interface ReservationRow {
  id: number;
  courtId: CourtId;
  date: string;
  startHour: number;
}

const toDto = (r: ReservationRow) => ({
  id: r.id,
  courtId: r.courtId,
  courtName: courtName(r.courtId),
  date: r.date,
  startHour: r.startHour,
  label: blockLabel(r.startHour),
});

const MAX_ACTIVE = 2;

const uniqueIndexOf = (err: unknown) => {
  const e = err as { code?: string; message?: string };
  if (e?.code !== 'SQLITE_CONSTRAINT_UNIQUE') return null;
  // SQLite reporta las columnas del índice violado.
  return e.message?.includes('reservations.user_id') ? 'USER_OVERLAP' : 'SLOT_TAKEN';
};

export const createReservation = (db: Db, userId: number, input: unknown) => {
  const body = (input ?? {}) as Record<string, unknown>;
  const courtId = parseCourtId(body.courtId);
  const date = parseDate(body.date);
  const startHour = parseStartHour(body.startHour);
  if (!isOpenHour(startHour)) throw appError('OUTSIDE_HOURS');
  if (!isInWindow(date)) throw appError('OUT_OF_WINDOW');
  if (hasStarted(date, startHour)) throw appError('PAST_SLOT');

  // BEGIN IMMEDIATE: toma el bloqueo de escritura antes de leer, ninguna otra conexión
  // puede intercalar una escritura entre la comprobación y el INSERT (research R1).
  const insert = db.transaction(() => {
    const slotTaken = db
      .prepare("SELECT 1 FROM reservations WHERE court_id = ? AND date = ? AND start_hour = ? AND status = 'vigente'")
      .get(courtId, date, startHour);
    if (slotTaken) throw appError('SLOT_TAKEN');

    const overlap = db
      .prepare("SELECT 1 FROM reservations WHERE user_id = ? AND date = ? AND start_hour = ? AND status = 'vigente'")
      .get(userId, date, startHour);
    if (overlap) throw appError('USER_OVERLAP');

    const now = Date.now();
    const vigentes = db
      .prepare("SELECT date, start_hour AS startHour FROM reservations WHERE user_id = ? AND status = 'vigente'")
      .all(userId) as { date: string; startHour: number }[];
    const active = vigentes.filter((r) => now < blockEndUtc(r.date, r.startHour)).length;
    if (active >= MAX_ACTIVE) throw appError('MAX_ACTIVE');

    const { lastInsertRowid } = db
      .prepare(
        "INSERT INTO reservations (user_id, court_id, date, start_hour, status, created_at) VALUES (?, ?, ?, ?, 'vigente', ?)",
      )
      .run(userId, courtId, date, startHour, now);
    return Number(lastInsertRowid);
  });

  try {
    const id = insert.immediate();
    return toDto({ id, courtId, date, startHour });
  } catch (err) {
    const code = uniqueIndexOf(err);
    if (code) throw appError(code); // red de seguridad: índices únicos parciales
    throw err;
  }
};

/** "Mis Reservas": próximas (activas, asc) e historial (terminadas, desc). Ver data-model.md. */
export const listMyReservations = (db: Db, userId: number) => {
  const rows = db
    .prepare(
      `SELECT id, court_id AS courtId, date, start_hour AS startHour FROM reservations
        WHERE user_id = ? AND status = 'vigente' ORDER BY date ASC, start_hour ASC`,
    )
    .all(userId) as ReservationRow[];
  const now = Date.now();
  const upcoming = rows
    .filter((r) => now < blockEndUtc(r.date, r.startHour))
    .map((r) => ({ ...toDto(r), cancellable: !hasStarted(r.date, r.startHour) }));
  const history = rows
    .filter((r) => now >= blockEndUtc(r.date, r.startHour))
    .reverse()
    .map((r) => ({ ...toDto(r), cancellable: false }));
  return { upcoming, history };
};

/** Cancela una reserva propia que aún no inició (FR-023, FR-024, FR-007). */
export const cancelReservation = (db: Db, userId: number, id: number) => {
  db.transaction(() => {
    const row = db
      .prepare("SELECT date, start_hour AS startHour FROM reservations WHERE id = ? AND user_id = ? AND status = 'vigente'")
      .get(id, userId) as { date: string; startHour: number } | undefined;
    if (!row) throw appError('RESERVATION_NOT_FOUND');
    if (hasStarted(row.date, row.startHour)) throw appError('ALREADY_STARTED');
    db.prepare("UPDATE reservations SET status = 'cancelada', cancelled_at = ? WHERE id = ?").run(Date.now(), id);
  }).immediate();
};
