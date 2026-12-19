// Estado de sesión compartido: usuario actual, guardia de rutas y cierre de sesión.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router';
import { apiFetch, setUnauthenticatedHandler } from './api';
import type { User } from './types';

interface SessionState {
  user: User | null | undefined; // undefined = cargando
  setUser: (u: User | null) => void;
}

const SessionContext = createContext<SessionState>({ user: undefined, setUser: () => {} });

export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  // Una sola vez al cargar la app. Ante un 401 posterior solo se marca la sesión como
  // cerrada: RequireAuth redirige a /login y las rutas públicas (/login, /registro) no se tocan.
  useEffect(() => {
    setUnauthenticatedHandler(() => setUser(null));
    apiFetch<{ user: User }>('/api/auth/me', { authRedirect: false })
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, []);

  return <SessionContext.Provider value={{ user, setUser }}>{children}</SessionContext.Provider>;
}

/** Rutas que exigen sesión (FR-006): sin ella redirige a /login. */
export function RequireAuth() {
  const { user } = useSession();
  if (user === undefined) return <p className="p-6 text-slate-500">Cargando…</p>;
  if (user === null) return <Navigate to="/login" replace />;
  return <Outlet />;
}

/** Rutas públicas de acceso: con sesión activa redirige a /canchas. */
export function GuestOnly() {
  const { user } = useSession();
  if (user === undefined) return <p className="p-6 text-slate-500">Cargando…</p>;
  if (user) return <Navigate to="/canchas" replace />;
  return <Outlet />;
}

export const useLogout = () => {
  const { setUser } = useSession();
  const navigate = useNavigate();
  return useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Aunque falle la red, se sale localmente.
    } finally {
      setUser(null);
      navigate('/login', { replace: true });
    }
  }, [setUser, navigate]);
};
