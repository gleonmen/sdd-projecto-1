// Worker de la prueba de concurrencia (SC-001): una conexión propia por worker.
import { parentPort, workerData } from 'node:worker_threads';
import { openDb } from '../src/db.js';
import { AppError } from '../src/errors.js';
import { createReservation } from '../src/reservations.js';

const { dbPath, userId, barrier, slot } = workerData as {
  dbPath: string;
  userId: number;
  barrier: SharedArrayBuffer;
  slot: { courtId: string; date: string; startHour: number };
};

const db = openDb(dbPath);
const flag = new Int32Array(barrier);

parentPort!.postMessage({ type: 'ready' });
Atomics.wait(flag, 0, 0); // todos arrancan a la vez

try {
  createReservation(db, userId, slot);
  parentPort!.postMessage({ type: 'done', result: 'ok' });
} catch (err) {
  parentPort!.postMessage({ type: 'done', result: err instanceof AppError ? err.code : `ERROR: ${String(err)}` });
} finally {
  db.close();
}
