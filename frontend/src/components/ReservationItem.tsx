import { formatDate } from '../api';
import type { Reservation } from '../types';

interface ReservationItemProps {
  reservation: Reservation;
  onCancel?: (r: Reservation) => void;
}

/** "Cancha Belén — 20/12/2026 — 14:00–15:00" (FR-022). */
export const describeReservation = (r: Reservation) => `${r.courtName} — ${formatDate(r.date)} — ${r.label}`;

export function ReservationItem({ reservation, onCancel }: ReservationItemProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
      <span className="tabular-nums">{describeReservation(reservation)}</span>
      {reservation.cancellable && onCancel && (
        <button
          type="button"
          onClick={() => onCancel(reservation)}
          aria-label={`Cancelar ${describeReservation(reservation)}`}
          className="rounded-lg border border-red-300 px-3 py-1 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600"
        >
          Cancelar
        </button>
      )}
    </li>
  );
}
