// Tiempo de negocio en hora de Colombia (UTC−5 fijo, sin horario de verano). Ver research R3.
// Todas las funciones leen Date.now(), controlable en pruebas con vi.setSystemTime.

const OFFSET_MS = 5 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const WINDOW_DAYS = 7;

// Horario de atención (FR-028): de 06:00 a 21:00; el último bloque es 20:00–21:00.
export const OPEN_HOUR = 6;
export const CLOSE_HOUR = 21;
export const OPEN_HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i);
export const isOpenHour = (startHour: number) => startHour >= OPEN_HOUR && startHour < CLOSE_HOUR;

const pad = (n: number) => String(n).padStart(2, '0');

const toDateString = (bogotaShiftedMs: number) => {
  const d = new Date(bogotaShiftedMs);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const nowInBogota = () => {
  const shifted = new Date(Date.now() - OFFSET_MS);
  return {
    date: toDateString(shifted.getTime()),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
};

export const todayInBogota = () => nowInBogota().date;

export const bookingWindow = (): string[] => {
  const base = Date.now() - OFFSET_MS;
  return Array.from({ length: WINDOW_DAYS }, (_, i) => toDateString(base + i * DAY_MS));
};

export const isInWindow = (date: string) => bookingWindow().includes(date);

export const blockStartUtc = (date: string, startHour: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, startHour) + OFFSET_MS;
};

export const blockEndUtc = (date: string, startHour: number) => blockStartUtc(date, startHour) + HOUR_MS;

export const hasStarted = (date: string, startHour: number) => Date.now() >= blockStartUtc(date, startHour);

export const hasEnded = (date: string, startHour: number) => Date.now() >= blockEndUtc(date, startHour);

export const blockLabel = (startHour: number) => `${pad(startHour)}:00–${pad(startHour + 1)}:00`;
