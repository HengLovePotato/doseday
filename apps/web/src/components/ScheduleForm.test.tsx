import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Schedule } from '../api/types';
import { ScheduleForm } from './ScheduleForm';

describe('ScheduleForm', () => {
  it('switches fields by kind and submits a weekly schedule', async () => {
    const onSubmit = vi.fn();
    render(
      <ScheduleForm unit="capsule" tomorrow="2026-12-24" onSubmit={onSubmit} onCancel={() => {}} />,
    );
    expect(screen.queryByRole('button', { name: 'Thu' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText('Some weekdays'));
    await userEvent.click(screen.getByRole('button', { name: 'Thu' }));
    expect(screen.getByRole('button', { name: 'Thu' })).toHaveAttribute('aria-pressed', 'true');
    const dose = screen.getByLabelText('Amount per dose (capsule)');
    await userEvent.clear(dose);
    await userEvent.type(dose, '2');
    await userEvent.click(screen.getByRole('button', { name: 'Add schedule' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'WEEKLY',
        daysOfWeek: [1, 4],
        times: ['08:00'],
        doseAmount: 2,
      }),
    );
  });

  it('shows validation errors instead of submitting', async () => {
    const onSubmit = vi.fn();
    render(
      <ScheduleForm unit="tablet" tomorrow="2026-12-24" onSubmit={onSubmit} onCancel={() => {}} />,
    );
    await userEvent.click(screen.getByLabelText('Every few days'));
    const every = screen.getByLabelText('Repeat every (days)');
    await userEvent.clear(every);
    await userEvent.type(every, '1');
    await userEvent.click(screen.getByRole('button', { name: 'Add schedule' }));
    expect(screen.getByText('Every 2 to 365 days.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('explains that editing a schedule with history starts tomorrow', () => {
    const schedule: Schedule = {
      id: 'abc',
      medicationId: 'm1',
      kind: 'DAILY',
      times: ['08:00'],
      daysOfWeek: [],
      intervalDays: null,
      doseAmount: 1,
      startDate: '2026-11-01',
      endDate: null,
      maxPerDay: null,
      minHoursBetween: null,
      instructions: null,
      hasHistory: true,
      activeToday: true,
    };
    render(
      <ScheduleForm
        schedule={schedule}
        unit="tablet"
        tomorrow="2026-12-24"
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByText(/starts the new timing from/)).toBeInTheDocument();
    expect(screen.getByLabelText('Start date')).toHaveValue('2026-12-24');
  });
});
