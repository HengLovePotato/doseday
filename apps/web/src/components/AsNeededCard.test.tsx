import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AsNeeded } from '../api/types';
import { AsNeededCard } from './AsNeededCard';

const item: AsNeeded = {
  scheduleId: 's9',
  medicationId: 'm9',
  medicationName: 'Paracetamol',
  strength: '500 mg',
  colour: '#2563eb',
  unit: 'tablet',
  amount: 2,
  maxPerDay: 4,
  minHoursBetween: 4,
  instructions: null,
  takenInLast24h: 1,
  lastTakenAt: '2026-12-23T02:00:00.000Z',
  allowedNow: true,
  nextAllowedAt: null,
  todaysDoses: [
    {
      id: 'd1',
      medicationId: 'm9',
      medicationName: 'Paracetamol',
      colour: '#2563eb',
      unit: 'tablet',
      scheduleId: 's9',
      scheduledFor: null,
      status: 'TAKEN',
      takenAt: '2026-12-23T02:00:00.000Z',
      amount: 2,
      note: 'headache',
      asNeeded: true,
    },
  ],
};

describe('AsNeededCard', () => {
  it('logs a dose and undoes one from today', async () => {
    const onLog = vi.fn();
    const onUndo = vi.fn();
    render(
      <AsNeededCard
        item={item}
        timezone="UTC"
        today="2026-12-23"
        isToday
        onLog={onLog}
        onUndo={onUndo}
      />,
    );
    expect(screen.getByText('1 of 4 in the last 24 h')).toBeInTheDocument();
    expect(screen.getByText(/02:00 · 2 tablets/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /log dose/i }));
    await userEvent.click(screen.getByRole('button', { name: /undo dose at 02:00/i }));
    expect(onLog).toHaveBeenCalledOnce();
    expect(onUndo).toHaveBeenCalledWith('d1');
  });

  it('disables logging and says when the next dose is allowed', () => {
    render(
      <AsNeededCard
        item={{ ...item, allowedNow: false, nextAllowedAt: '2026-12-23T06:00:00.000Z' }}
        timezone="UTC"
        today="2026-12-23"
        isToday
        onLog={() => {}}
        onUndo={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /log dose/i })).toBeDisabled();
    expect(screen.getByText(/Next dose allowed today 06:00/)).toBeInTheDocument();
  });

  it('is read-only on other days', () => {
    render(
      <AsNeededCard
        item={item}
        timezone="UTC"
        today="2026-12-24"
        isToday={false}
        onLog={() => {}}
        onUndo={() => {}}
      />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
