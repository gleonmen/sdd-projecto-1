// Catálogo de errores: códigos y mensajes exactos de contracts/api.md (Principio V, FR-020).

export const ERRORS = {
  INVALID_REQUEST: { status: 400, message: 'La solicitud no es válida. Revisa los datos e intenta de nuevo.' },
  INVALID_EMAIL: { status: 400, message: 'Ingresa un correo electrónico válido.' },
  WEAK_PASSWORD: { status: 400, message: 'La contraseña debe tener al menos 8 caracteres.' },
  OUTSIDE_HOURS: { status: 400, message: 'Solo puedes reservar entre las 06:00 y las 21:00.' },
  PAST_SLOT: { status: 400, message: 'No puedes reservar en un horario que ya pasó' },
  OUT_OF_WINDOW: { status: 400, message: 'Solo puedes reservar desde hoy hasta 6 días después.' },
  UNAUTHENTICATED: { status: 401, message: 'Tu sesión no está activa. Inicia sesión para continuar.' },
  INVALID_CREDENTIALS: { status: 401, message: 'Correo o contraseña incorrectos' },
  RESERVATION_NOT_FOUND: { status: 404, message: 'No encontramos esa reserva.' },
  EMAIL_TAKEN: { status: 409, message: 'Este correo ya está registrado' },
  SLOT_TAKEN: { status: 409, message: 'La cancha ya fue reservada en este horario' },
  USER_OVERLAP: { status: 409, message: 'Ya tienes una reserva en este horario' },
  MAX_ACTIVE: {
    status: 409,
    message: 'Ya tienes 2 reservas activas, el máximo permitido. Cancela una o espera a que termine para hacer otra.',
  },
  ALREADY_STARTED: { status: 409, message: 'Esta reserva ya inició y no puede cancelarse' },
  TOO_MANY_ATTEMPTS: { status: 429, message: 'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.' },
  INTERNAL: { status: 500, message: 'Ocurrió un error inesperado. Intenta de nuevo más tarde.' },
} as const;

export type ErrorCode = keyof typeof ERRORS;

// Errores de negocio como objetos Error con code/status, sin clases (Principio IV).
export interface AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly isAppError: true;
}

export const appError = (code: ErrorCode): AppError =>
  Object.assign(new Error(ERRORS[code].message), {
    code,
    status: ERRORS[code].status,
    isAppError: true as const,
  });

export const isAppError = (err: unknown): err is AppError =>
  typeof err === 'object' && err !== null && (err as { isAppError?: unknown }).isAppError === true;

export const toErrorBody = (code: ErrorCode) => ({
  error: { code, message: ERRORS[code].message },
});
