// Cliente HTTP: JSON, redirección a /login ante sesión inválida y mensajes amigables (FR-020).
import { ApiError } from './types';

export const GENERIC_ERROR = 'Ocurrió un error inesperado. Intenta de nuevo más tarde.';

/** Lo reemplaza SessionProvider (marca la sesión como cerrada); por defecto recarga en /login. */
let onUnauthenticated = () => {
  if (window.location.pathname !== '/login') window.location.assign('/login');
};

export const setUnauthenticatedHandler = (handler: () => void) => {
  onUnauthenticated = handler;
};

export const apiFetch = async <T>(
  path: string,
  options: { method?: string; body?: unknown; authRedirect?: boolean } = {},
): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: options.body !== undefined || options.method === 'POST' ? { 'Content-Type': 'application/json' } : {},
      body: options.body !== undefined ? JSON.stringify(options.body) : options.method === 'POST' ? '{}' : undefined,
    });
  } catch {
    throw new ApiError('NETWORK', GENERIC_ERROR, 0);
  }

  if (res.status === 204) return undefined as T;

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ApiError('INTERNAL', GENERIC_ERROR, res.status);
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } })?.error;
    const code = typeof err?.code === 'string' ? err.code : 'INTERNAL';
    const message = typeof err?.message === 'string' ? err.message : GENERIC_ERROR;
    if (res.status === 401 && code === 'UNAUTHENTICATED' && options.authRedirect !== false) onUnauthenticated();
    throw new ApiError(code, message, res.status);
  }
  return data as T;
};

export const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : GENERIC_ERROR);

/** "2026-12-20" → "20/12/2026" (FR-022). */
export const formatDate = (date: string) => {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
};
