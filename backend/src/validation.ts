// Validadores puros de entrada (FR-019). Lanzan AppError 400 según contracts/api.md.
import { AppError } from './errors.js';
import { isCourtId, type CourtId } from './courts.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const parseEmail = (value: unknown): string => {
  if (typeof value !== 'string') throw new AppError('INVALID_EMAIL');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new AppError('INVALID_EMAIL');
  return email;
};

export const parsePassword = (value: unknown): string => {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    throw new AppError('WEAK_PASSWORD');
  }
  return value;
};

export const parseCourtId = (value: unknown): CourtId => {
  if (!isCourtId(value)) throw new AppError('INVALID_REQUEST');
  return value;
};

export const parseDate = (value: unknown): string => {
  if (typeof value !== 'string' || !DATE_RE.test(value)) throw new AppError('INVALID_REQUEST');
  const [y, m, d] = value.split('-').map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    throw new AppError('INVALID_REQUEST');
  }
  return value;
};

export const parseStartHour = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 23) {
    throw new AppError('INVALID_REQUEST');
  }
  return value;
};

export const parseId = (value: unknown): number => {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) throw new AppError('INVALID_REQUEST');
  return n;
};
