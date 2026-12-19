// Tira de 7 días (hoy + 6, hora de Colombia). No permite elegir otras fechas (FR-009).

const OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const pad = (n: number) => String(n).padStart(2, '0');

export interface Day {
  date: string; // YYYY-MM-DD
  weekday: string;
  short: string; // dd/mm
}

export const bookingWindow = (now = Date.now()): Day[] =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - OFFSET_MS + i * DAY_MS);
    return {
      date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      weekday: i === 0 ? 'Hoy' : WEEKDAYS[d.getUTCDay()],
      short: `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`,
    };
  });

interface DayStripProps {
  days: Day[];
  selected: string;
  onSelect: (date: string) => void;
}

export function DayStrip({ days, selected, onSelect }: DayStripProps) {
  return (
    <div role="group" aria-label="Elige el día" className="flex gap-2 overflow-x-auto pb-1">
      {days.map((d) => {
        const active = d.date === selected;
        return (
          <button
            key={d.date}
            type="button"
            aria-pressed={active}
            aria-label={`${d.weekday} ${d.short}`}
            onClick={() => onSelect(d.date)}
            className={`flex min-w-16 flex-col items-center rounded-lg border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
              active
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-600'
            }`}
          >
            <span className="font-semibold">{d.weekday}</span>
            <span>{d.short}</span>
          </button>
        );
      })}
    </div>
  );
}
