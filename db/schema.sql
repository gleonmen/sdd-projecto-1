-- Esquema de Reservas de Pádel (ver specs/001-padel-court-booking/data-model.md)
-- Fechas/horas de negocio en hora de Colombia; marcas técnicas en ms UTC.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS courts (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  court_id     TEXT    NOT NULL REFERENCES courts(id),
  date         TEXT    NOT NULL,
  start_hour   INTEGER NOT NULL CHECK (start_hour BETWEEN 0 AND 23),
  status       TEXT    NOT NULL DEFAULT 'vigente' CHECK (status IN ('vigente', 'cancelada')),
  created_at   INTEGER NOT NULL,
  cancelled_at INTEGER
);

-- Principio II / FR-015: nunca dos reservas vigentes en el mismo bloque de una cancha.
CREATE UNIQUE INDEX IF NOT EXISTS ux_reservations_slot
  ON reservations (court_id, date, start_hour) WHERE status = 'vigente';

-- FR-027: un usuario no puede tener dos reservas vigentes a la misma hora.
CREATE UNIQUE INDEX IF NOT EXISTS ux_reservations_user_slot
  ON reservations (user_id, date, start_hour) WHERE status = 'vigente';

CREATE INDEX IF NOT EXISTS ix_reservations_user
  ON reservations (user_id, status, date, start_hour);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash       TEXT    PRIMARY KEY,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at       INTEGER NOT NULL,
  last_activity_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  email        TEXT    PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER
);
