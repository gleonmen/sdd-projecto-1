// Conexión SQLite con better-sqlite3: pragmas, esquema y siembra del catálogo de canchas.
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COURTS } from './courts.js';

export type Db = Database.Database;

const SCHEMA_PATH = fileURLToPath(new URL('../../db/schema.sql', import.meta.url));
const DEFAULT_DB_PATH = fileURLToPath(new URL('../../db/padel.db', import.meta.url));

export const openDb = (path: string = process.env.PADEL_DB_PATH ?? DEFAULT_DB_PATH): Db => {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  const seed = db.prepare('INSERT OR IGNORE INTO courts (id, name) VALUES (?, ?)');
  db.transaction(() => COURTS.forEach((c) => seed.run(c.id, c.name)))();
  return db;
};
