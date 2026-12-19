// Grilla de 24 bloques: texto "Disponible"/"Reservado" (no solo color) y bloques pasados deshabilitados.
import type { Block } from '../types';

interface SlotGridProps {
  blocks: Block[];
  onSelect: (block: Block) => void;
}

const STATUS_TEXT = { disponible: 'Disponible', reservado: 'Reservado' } as const;

export function SlotGrid({ blocks, onSelect }: SlotGridProps) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6" aria-label="Bloques horarios">
      {blocks.map((b) => {
        const text = STATUS_TEXT[b.status];
        const past = b.status === 'disponible' && !b.selectable;
        const style = b.selectable
          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 cursor-pointer'
          : b.status === 'reservado'
            ? 'border-slate-300 bg-slate-200 text-slate-700 cursor-not-allowed'
            : 'border-slate-200 bg-slate-50 text-slate-500 cursor-not-allowed';
        return (
          <li key={b.startHour}>
            <button
              type="button"
              disabled={!b.selectable}
              aria-label={`${b.label}, ${text}${past ? ', ya pasó' : ''}`}
              onClick={() => b.selectable && onSelect(b)}
              className={`flex w-full flex-col items-start rounded-lg border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${style}`}
            >
              <span className="font-semibold tabular-nums">{b.label}</span>
              <span className="text-sm">{text}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
