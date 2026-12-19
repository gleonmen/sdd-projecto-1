import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlotGrid } from '../src/components/SlotGrid';
import type { Block } from '../src/types';

afterEach(cleanup);

const pad = (n: number) => String(n).padStart(2, '0');
const blocks: Block[] = Array.from({ length: 24 }, (_, h) => ({
  startHour: h,
  label: `${pad(h)}:00–${pad(h + 1)}:00`,
  status: h === 18 ? 'reservado' : 'disponible',
  selectable: h > 14 && h !== 18,
}));

describe('SlotGrid', () => {
  it('muestra 24 bloques con el texto de su estado', () => {
    render(<SlotGrid blocks={blocks} onSelect={() => {}} />);
    const items = within(screen.getByRole('list', { name: 'Bloques horarios' })).getAllByRole('button');
    expect(items).toHaveLength(24);
    expect(within(items[18]).getByText('Reservado')).toBeTruthy();
    expect(within(items[20]).getByText('Disponible')).toBeTruthy();
    expect(screen.getAllByText('Reservado')).toHaveLength(1);
  });

  it('solo llama a onSelect en bloques seleccionables', async () => {
    const onSelect = vi.fn();
    render(<SlotGrid blocks={blocks} onSelect={onSelect} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^18:00–19:00, Reservado/ }));
    await user.click(screen.getByRole('button', { name: /^10:00–11:00, Disponible, ya pasó/ }));
    expect(onSelect).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '20:00–21:00, Disponible' }));
    expect(onSelect).toHaveBeenCalledWith(blocks[20]);
  });
});
