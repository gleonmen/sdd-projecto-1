import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { apiFetch, errorMessage, formatDate } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { bookingWindow, DayStrip } from '../components/DayStrip';
import { SlotGrid } from '../components/SlotGrid';
import type { Availability, Block, Reservation } from '../types';

export function CourtPage() {
  const { courtId = '' } = useParams();
  const days = useMemo(() => bookingWindow(), []);
  const [date, setDate] = useState(days[0].date);
  const [data, setData] = useState<Availability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Block | null>(null);
  const [success, setSuccess] = useState('');

  const load = useCallback(async ({ keepError = false } = {}) => {
    setLoading(true);
    if (!keepError) setError('');
    try {
      const params = new URLSearchParams({ date });
      setData(await apiFetch<Availability>(`/api/courts/${encodeURIComponent(courtId)}/availability?${params}`));
    } catch (err) {
      setData(null);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [courtId, date]);

  useEffect(() => {
    load();
  }, [load]);

  const changeDate = (d: string) => {
    setSuccess('');
    setDate(d);
  };

  const confirm = async () => {
    if (!selected) return;
    try {
      const { reservation } = await apiFetch<{ reservation: Reservation }>('/api/reservations', {
        method: 'POST',
        body: { courtId, date, startHour: selected.startHour },
      });
      setSuccess(
        `Reserva confirmada: ${reservation.courtName} — ${formatDate(reservation.date)} — ${reservation.label}`,
      );
    } catch (err) {
      setSuccess('');
      setError(errorMessage(err));
    } finally {
      setSelected(null);
      // Se recarga siempre: ante SLOT_TAKEN la grilla muestra el estado real (FR-016).
      await load({ keepError: true });
    }
  };

  return (
    <section>
      <Link to="/canchas" className="text-sm text-emerald-700 underline">
        ← Todas las canchas
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{data?.court.name ?? 'Disponibilidad'}</h1>
      <div className="mt-4">
        <DayStrip days={days} selected={date} onSelect={changeDate} />
      </div>
      {success && (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-emerald-900">
          {success}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}
      <div className="mt-6" aria-busy={loading}>
        {loading && !data ? (
          <p className="text-slate-500">Cargando disponibilidad…</p>
        ) : (
          data && (
            <SlotGrid
              blocks={data.blocks}
              onSelect={(b) => {
                setError('');
                setSuccess('');
                setSelected(b);
              }}
            />
          )
        )}
      </div>
      <ConfirmDialog
        open={selected !== null}
        title="Confirmar reserva"
        message={selected ? `${data?.court.name ?? ''} — ${formatDate(date)} — ${selected.label}` : ''}
        confirmLabel="Confirmar"
        onConfirm={confirm}
        onCancel={() => setSelected(null)}
      />
    </section>
  );
}
