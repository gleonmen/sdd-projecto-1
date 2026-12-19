// SC-001: con 20 confirmaciones simultáneas sobre el mismo bloque, exactamente una tiene éxito.
// Cada worker usa su propia conexión SQLite, así se prueba la atomicidad real entre conexiones (research R11).
import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { bookingWindow } from '../src/time.js';
import { createUserWithSession, makeTestApp } from './helpers.js';

const WORKERS = 20;

describe('concurrencia (SC-001, Principio II)', () => {
  it(`${WORKERS} reservas simultáneas del mismo bloque: 1 éxito y ${WORKERS - 1} SLOT_TAKEN`, async () => {
    const { db, dbPath } = makeTestApp();
    const users = Array.from({ length: WORKERS }, (_, i) => createUserWithSession(db, `u${i}@correo.com`).userId);
    const slot = { courtId: 'belen', date: bookingWindow()[1], startHour: 12 };
    const barrier = new SharedArrayBuffer(4);
    const flag = new Int32Array(barrier);

    let ready = 0;
    const results = await new Promise<string[]>((resolve, reject) => {
      const out: string[] = [];
      for (const userId of users) {
        const worker = new Worker(new URL('./concurrencyWorker.ts', import.meta.url), {
          execArgv: ['--import', 'tsx'],
          workerData: { dbPath, userId, barrier, slot },
        });
        worker.on('error', reject);
        worker.on('message', (msg: { type: string; result?: string }) => {
          if (msg.type === 'ready' && ++ready === WORKERS) {
            Atomics.store(flag, 0, 1);
            Atomics.notify(flag, 0);
          }
          if (msg.type === 'done') {
            out.push(msg.result!);
            if (out.length === WORKERS) resolve(out);
          }
        });
      }
    });

    expect(results.filter((r) => r === 'ok')).toHaveLength(1);
    expect(results.filter((r) => r === 'SLOT_TAKEN')).toHaveLength(WORKERS - 1);
    const { n } = db
      .prepare("SELECT COUNT(*) AS n FROM reservations WHERE court_id = ? AND date = ? AND start_hour = ? AND status = 'vigente'")
      .get(slot.courtId, slot.date, slot.startHour) as { n: number };
    expect(n).toBe(1);
  }, 30_000);
});
