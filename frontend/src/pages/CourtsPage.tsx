import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch, errorMessage } from '../api';
import type { Court } from '../types';

export function CourtsPage() {
  const [courts, setCourts] = useState<Court[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ courts: Court[] }>('/api/courts')
      .then((d) => setCourts(d.courts))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  return (
    <section>
      <h1 className="text-2xl font-bold">Canchas</h1>
      <p className="mt-1 text-slate-600">Elige una cancha para ver su disponibilidad.</p>
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      {!courts && !error && <p className="mt-4 text-slate-500">Cargando…</p>}
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courts?.map((c) => (
          <li key={c.id}>
            <Link
              to={`/canchas/${c.id}`}
              className="block rounded-xl border border-slate-200 bg-white p-5 font-medium shadow-sm hover:border-emerald-600 hover:shadow focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
