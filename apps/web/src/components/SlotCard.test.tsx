import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Slot } from '../api/types';
import { SlotCard } from './SlotCard';

const slot: Slot = {
  scheduleId: 's1',
  medicationId: 'm1',
  medicationName: 'Metformin',
  strength: '500 mg',
  colour: '#0f766e',
  unit: 'tablet',
  amount: 1,
  time: '08:00',
  scheduledFor: '2026-12-23T00:00:00.000Z',
  status: 'due',
  instructions: 'With food',
  log: null,
  canLog: true,
};

describe('SlotCard', () => {
  it('offers Take and Skip for an unlogged dose', async () => {
    const onAction = vi.fn();
    render(<SlotCard slot={slot} timezone="Asia/Kuala_Lumpur" onAction={onAction} />);
    expect(screen.getByText('Due now')).toBeInTheDocument();
    expect(screen.getByText(/With food/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /take/i }));
    await userEvent.click(screen.getByRole('button', { name: /skip/i }));
    expect(onAction.mock.calls).toEqual([['take'], ['skip']]);
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
  });

  it('shows when a dose was taken and offers Undo only', async () => {
    const onAction = vi.fn();
    const taken: Slot = {
      ...slot,
      status: 'taken',
      log: {
        id: 'l1',
        status: 'TAKEN',
        takenAt: '2026-12-23T00:10:00.000Z',
        note: 'after breakfast',
      },
    };
    render(<SlotCard slot={taken} timezone="Asia/Kuala_Lumpur" onAction={onAction} />);
    expect(screen.getByText('Taken at 08:10')).toBeInTheDocument();
    expect(screen.getByText('“after breakfast”')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^take$/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(onAction).toHaveBeenCalledWith('undo');
  });

  it('lets a skipped dose be taken anyway', () => {
    render(
      <SlotCard
        slot={{
          ...slot,
          status: 'skipped',
          log: { id: 'l1', status: 'SKIPPED', takenAt: null, note: null },
        }}
        timezone="UTC"
        onAction={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /take anyway/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /undo/i })).toBeInTheDocument();
  });

  it('hides controls for doses that can no longer be changed', () => {
    render(
      <SlotCard
        slot={{ ...slot, status: 'missed', canLog: false }}
        timezone="UTC"
        onAction={() => {}}
      />,
    );
    expect(screen.getByText('Missed')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
