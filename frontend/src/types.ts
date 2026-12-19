// Tipos alineados con los cuerpos de contracts/api.md.

export interface User {
  id: number;
  email: string;
}

export interface Court {
  id: string;
  name: string;
}

export interface Block {
  startHour: number;
  label: string;
  status: 'disponible' | 'reservado';
  selectable: boolean;
}

export interface Availability {
  court: Court;
  date: string;
  blocks: Block[];
}

export interface Reservation {
  id: number;
  courtId: string;
  courtName: string;
  date: string;
  startHour: number;
  label: string;
  cancellable?: boolean;
}

export interface MyReservations {
  upcoming: Reservation[];
  history: Reservation[];
}

// Errores de la API como objetos Error con code/status, sin clases (Principio IV).
export interface ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly isApiError: true;
}

export const apiError = (code: string, message: string, status: number): ApiError =>
  Object.assign(new Error(message), { code, status, isApiError: true as const });

export const isApiError = (err: unknown): err is ApiError =>
  typeof err === 'object' && err !== null && (err as { isApiError?: unknown }).isApiError === true;
