import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, errorMessage } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { describeReservation, ReservationItem } from '../components/ReservationItem';
import type { MyReservations, Reservation } from '../types';

export function MyReservationsPage() {
  const [data, setData] = useState<MyReservations | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [toCancel, setToCancel] = useState<Reservation | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<MyReservations>('/api/reservations/mine'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const confirmCancel = async () => {
    if (!toCancel) return;
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/reservations/${toCancel.id}`, { method: 'DELETE' });
      setNotice(`Reserva cancelada: ${describeReservation(toCancel)}`);
    } catch (err) {
      setError(errorMessage(err)); // p. ej. "Esta reserva ya inició y no puede cancelarse"
    } finally {
      setToCancel(null);
      await load();
    }
  };

  const empty = data && data.upcoming.length === 0 && data.history.length === 0;

  return (
    <section>
      <h1 className="text-2xl font-bold">Mis Reservas</h1>
      {notice && (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-emerald-900">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}
      {!data && !error && <p className="mt-4 text-slate-500">Cargando…</p>}
      {empty && (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="text-slate-700">Aún no tienes reservas.</p>
          <Link
            to="/canchas"
            className="mt-3 inline-block rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
          >
            Reservar una cancha
          </Link>
        </div>
      )}
      {data && !empty && (
        <>
          <h2 className="mt-8 text-lg font-semibold">Próximas</h2>
          {data.upcoming.length === 0 ? (
            <p className="mt-2 text-slate-500">No tienes reservas próximas.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.upcoming.map((r) => (
                <ReservationItem key={r.id} reservation={r} onCancel={setToCancel} />
              ))}
            </ul>
          )}
          <h2 className="mt-8 text-lg font-semibold">Historial</h2>
          {data.history.length === 0 ? (
            <p className="mt-2 text-slate-500">Todavía no hay reservas en tu historial.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.history.map((r) => (
                <ReservationItem key={r.id} reservation={r} />
              ))}
            </ul>
          )}
        </>
      )}
      <ConfirmDialog
        open={toCancel !== null}
        title="Cancelar reserva"
        message={toCancel ? `¿Seguro que quieres cancelar ${describeReservation(toCancel)}?` : ''}
        confirmLabel="Sí, cancelar"
        cancelLabel="No, mantener"
        onConfirm={confirmCancel}
        onCancel={() => setToCancel(null)}
      />
    </section>
  );
}
