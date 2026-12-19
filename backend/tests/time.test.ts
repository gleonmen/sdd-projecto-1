import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  blockEndUtc,
  blockLabel,
  blockStartUtc,
  bookingWindow,
  hasEnded,
  hasStarted,
  isInWindow,
  nowInBogota,
  todayInBogota,
} from '../src/time.js';

afterEach(() => vi.useRealTimers());

const at = (iso: string) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
};

describe('time (hora de Colombia, UTC−5)', () => {
  it('el día en Bogotá cambia a las 05:00 UTC', () => {
    at('2026-12-20T04:59:00Z');
    expect(todayInBogota()).toBe('2026-12-19');
    at('2026-12-20T05:00:00Z');
    expect(todayInBogota()).toBe('2026-12-20');
    expect(nowInBogota()).toEqual({ date: '2026-12-20', hour: 0, minute: 0 });
  });

  it('la ventana tiene hoy + 6 días y cruza meses y años', () => {
    at('2026-12-28T15:00:00Z');
    expect(bookingWindow()).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
      '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
    expect(isInWindow('2027-01-03')).toBe(true);
    expect(isInWindow('2027-01-04')).toBe(false);
    expect(isInWindow('2026-12-27')).toBe(false);
  });

  it('el bloque 23 termina a las 00:00 del día siguiente', () => {
    expect(blockStartUtc('2026-12-20', 23)).toBe(Date.parse('2026-12-21T04:00:00Z'));
    expect(blockEndUtc('2026-12-20', 23)).toBe(Date.parse('2026-12-21T05:00:00Z'));
  });

  it('a las 14:20 el bloque 14 ya inició pero no terminó (bloque en curso)', () => {
    at('2026-12-20T19:20:00Z'); // 14:20 en Bogotá
    expect(hasStarted('2026-12-20', 14)).toBe(true);
    expect(hasEnded('2026-12-20', 14)).toBe(false);
    expect(hasStarted('2026-12-20', 15)).toBe(false);
    expect(hasEnded('2026-12-20', 13)).toBe(true);
  });

  it('genera las etiquetas de los bloques', () => {
    expect(blockLabel(0)).toBe('00:00–01:00');
    expect(blockLabel(9)).toBe('09:00–10:00');
    expect(blockLabel(23)).toBe('23:00–24:00');
  });
});
