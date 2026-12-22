import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { TodayView } from '../api/types';
import { mockFetch, renderWithProviders } from '../test/utils';
import { LoginPage } from './LoginPage';
import { RefillsPage } from './RefillsPage';
import { TodayPage } from './TodayPage';

const today: TodayView = {
  date: '2026-12-23',
  today: '2026-12-23',
  timezone: 'UTC',
  summary: { total: 2, taken: 1, skipped: 0, missed: 0, due: 1, upcoming: 0 },
  slots: [
    {
      scheduleId: 's1',
      medicationId: 'm1',
      medicationName: 'Metformin',
      strength: '500 mg',
      colour: '#0f766e',
      unit: 'tablet',
      amount: 1,
      time: '08:00',
      scheduledFor: '2026-12-23T08:00:00.000Z',
      status: 'taken',
      instructions: null,
      log: { id: 'l1', status: 'TAKEN', takenAt: '2026-12-23T08:05:00.000Z', note: null },
      canLog: true,
    },
    {
      scheduleId: 's2',
      medicationId: 'm2',
      medicationName: 'Atorvastatin',
      strength: '20 mg',
      colour: '#7c3aed',
      unit: 'tablet',
      amount: 1,
      time: '21:30',
      scheduledFor: '2026-12-23T21:30:00.000Z',
      status: 'due',
      instructions: 'At bedtime',
      log: null,
      canLog: true,
    },
  ],
  asNeeded: [],
  refillAlerts: [
    {
      medicationId: 'm2',
      medicationName: 'Atorvastatin',
      forecast: {
        stock: 4,
        dailyUse: 1,
        daysLeft: 4,
        runsOutOn: '2026-12-27',
        refillBy: '2026-12-23',
        status: 'refill_now',
      },
    },
  ],
};

describe('TodayPage', () => {
  it('groups doses by part of day, shows refill alerts and posts a Take', async () => {
    const calls = mockFetch((url) => {
      if (url.startsWith('/api/today')) return { body: today };
      if (url === '/api/doses/slot') return { body: today.slots[1] };
      return undefined;
    });
    renderWithProviders(<TodayPage />);
    expect(await screen.findByText('Wednesday 23 December')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '1 of 2 doses taken' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Morning' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Night' })).toBeInTheDocument();
    expect(screen.getByText(/Refill now · runs out Sun 27 Dec/)).toBeInTheDocument();

    const card = screen.getByRole('article', { name: 'Atorvastatin at 21:30' });
    await userEvent.click(card.querySelector('button')!);
    await waitFor(() => expect(calls.some((c) => c.url === '/api/doses/slot')).toBe(true));
    expect(calls.find((c) => c.url === '/api/doses/slot')!.body).toEqual({
      scheduleId: 's2',
      scheduledFor: '2026-12-23T21:30:00.000Z',
      action: 'take',
    });
  });

  it('shows the API error when an action is refused', async () => {
    mockFetch((url) => {
      if (url.startsWith('/api/today')) return { body: today };
      if (url === '/api/doses/slot')
        return {
          status: 409,
          body: {
            error: { code: 'ALREADY_TAKEN', message: 'This dose is already marked as taken.' },
          },
        };
      return undefined;
    });
    renderWithProviders(<TodayPage />);
    const card = await screen.findByRole('article', { name: 'Atorvastatin at 21:30' });
    await userEvent.click(card.querySelector('button')!);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This dose is already marked as taken.',
    );
  });

  it('invites adding a medication when nothing is scheduled', async () => {
    mockFetch(() => ({
      body: {
        ...today,
        slots: [],
        refillAlerts: [],
        summary: { ...today.summary, total: 0, taken: 0, due: 0 },
      },
    }));
    renderWithProviders(<TodayPage />);
    expect(await screen.findByText('Nothing scheduled')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /add a medication/i })).toHaveAttribute(
      'href',
      '/medications/new',
    );
  });
});

describe('LoginPage', () => {
  it('shows the error message for bad credentials', async () => {
    mockFetch(() => ({
      status: 401,
      body: { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } },
    }));
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
  });

  it('signs in and leaves the login page', async () => {
    const calls = mockFetch((url) =>
      url === '/api/auth/login' ? { body: { user: { id: 'u1', email: 'a@b.com' } } } : undefined,
    );
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
    expect(calls[0]).toMatchObject({
      url: '/api/auth/login',
      method: 'POST',
      body: { email: 'a@b.com', password: 'secret123' },
    });
  });
});

describe('RefillsPage', () => {
  it('lists the forecast with status badges', async () => {
    mockFetch(() => ({
      body: [
        {
          medicationId: 'm1',
          name: 'Atorvastatin',
          strength: '20 mg',
          unit: 'tablet',
          colour: '#7c3aed',
          refillLeadDays: 5,
          forecast: {
            stock: 4,
            dailyUse: 1,
            daysLeft: 4,
            runsOutOn: '2026-12-27',
            refillBy: '2026-12-23',
            status: 'refill_now',
          },
        },
        {
          medicationId: 'm2',
          name: 'Metformin',
          strength: null,
          unit: 'tablet',
          colour: '#0f766e',
          refillLeadDays: 7,
          forecast: {
            stock: 46,
            dailyUse: 2,
            daysLeft: 23,
            runsOutOn: '2027-01-15',
            refillBy: '2027-01-08',
            status: 'ok',
          },
        },
      ],
    }));
    renderWithProviders(<RefillsPage />);
    const rows = await screen.findAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('Atorvastatin');
    expect(rows[1]).toHaveTextContent('Refill now');
    expect(rows[2]).toHaveTextContent('Fri 8 Jan');
  });
});
