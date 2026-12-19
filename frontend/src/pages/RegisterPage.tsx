import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiFetch, errorMessage } from '../api';
import { useSession } from '../session';
import type { User } from '../types';
import { inputClass, primaryButton } from './LoginPage';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const { setUser } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // Validación de apoyo; el servidor valida siempre (FR-019).
    if (!EMAIL_RE.test(email.trim())) return setError('Ingresa un correo electrónico válido.');
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    setError('');
    setPending(true);
    try {
      const { user } = await apiFetch<{ user: User }>('/api/auth/register', {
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
      <h1 className="text-2xl font-bold">Crear cuenta</h1>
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
            autoComplete="new-password"
            required
            minLength={8}
            aria-describedby="password-hint"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          <span id="password-hint" className="mt-1 block text-xs text-slate-500">
            Mínimo 8 caracteres.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-medium text-emerald-700 underline">
          Iniciar sesión
        </Link>
      </p>
    </main>
  );
}
