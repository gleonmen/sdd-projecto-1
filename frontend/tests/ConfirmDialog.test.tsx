import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../src/components/ConfirmDialog';

afterEach(cleanup);

const setup = (onConfirm = vi.fn(() => new Promise<void>((r) => setTimeout(r, 50)))) => {
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      title="Confirmar reserva"
      message="Cancha Belén — 20/12/2026 — 14:00–15:00"
      confirmLabel="Confirmar"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { onConfirm, onCancel };
};

describe('ConfirmDialog', () => {
  it('llama a onConfirm una sola vez aunque se haga doble clic', async () => {
    const { onConfirm } = setup();
    const user = userEvent.setup();
    await user.dblClick(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancelar llama a onCancel y no a onConfirm', async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Volver' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('Esc cancela', async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.setup().keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('es un diálogo accesible', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Confirmar reserva' })).toBeTruthy();
  });
});
