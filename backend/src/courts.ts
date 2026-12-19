// Catálogo cerrado de canchas (Principio I) y cálculo de disponibilidad.
import type { Db } from './db.js';
import { blockLabel, hasStarted, OPEN_HOURS } from './time.js';

export const COURTS = [
  { id: 'laureles', name: 'Cancha Laureles' },
  { id: 'el-poblado', name: 'Cancha El Poblado' },
  { id: 'belen', name: 'Cancha Belén' },
  { id: 'robledo', name: 'Cancha Robledo' },
  { id: 'envigado', name: 'Cancha Envigado' },
] as const;

export type CourtId = (typeof COURTS)[number]['id'];

export const isCourtId = (value: unknown): value is CourtId =>
  typeof value === 'string' && COURTS.some((c) => c.id === value);

export const courtName = (id: CourtId) => COURTS.find((c) => c.id === id)!.name;

/** Bloques del horario de atención de una cancha y fecha (data-model.md, "Bloque horario"; FR-028). */
export const getAvailability = (db: Db, courtId: CourtId, date: string) => {
  const taken = new Set(
    (
      db
        .prepare("SELECT start_hour AS h FROM reservations WHERE court_id = ? AND date = ? AND status = 'vigente'")
        .all(courtId, date) as { h: number }[]
    ).map((r) => r.h),
  );
  const blocks = OPEN_HOURS.map((startHour) => {
    const status = taken.has(startHour) ? ('reservado' as const) : ('disponible' as const);
    return {
      startHour,
      label: blockLabel(startHour),
      status,
      selectable: status === 'disponible' && !hasStarted(date, startHour),
    };
  });
  return { court: { id: courtId, name: courtName(courtId) }, date, blocks };
};
