import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiFetch, errorMessage } from '../api';
import { useSession } from '../session';
import type { User } from '../types';

export const inputClass =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-emerald-600 focus:outline-2 focus:outline-emerald-600';
export const primaryButton =
  'w-full rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60';

export function LoginPage() {
  const { setUser } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const { user } = await apiFetch<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setUser(user);
      navigate('/canchas', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="text-2xl font-bold">Iniciar sesión</h1>
      <p className="mt-1 text-slate-600">Reserva tu cancha de pádel en Medellín.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        <label className="block">
          <span className="text-sm font-medium">Correo electrónico</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Contraseña</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className="font-medium text-emerald-700 underline">
          Crear cuenta
        </Link>
      </p>
    </main>
  );
}
