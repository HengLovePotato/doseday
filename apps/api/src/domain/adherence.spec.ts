import { describe, expect, it } from 'vitest';
import {
  type DayAdherence,
  type LoggedSlot,
  computeAdherence,
  dayStatus,
  streaks,
  windowStart,
} from './adherence.js';
import type { ScheduleRule } from './schedule.js';

const rule: ScheduleRule = {
  id: 's1',
  medicationId: 'm1',
  kind: 'DAILY',
  times: ['08:00', '20:00'],
  daysOfWeek: [],
  intervalDays: null,
  doseAmount: 1,
  startDate: '2026-12-01',
  endDate: null,
  maxPerDay: null,
  minHoursBetween: null,
};

const taken = (iso: string, minutesLate = 0): LoggedSlot => ({
  scheduleId: 's1',
  scheduledFor: new Date(iso),
  status: 'TAKEN',
  takenAt: new Date(new Date(iso).getTime() + minutesLate * 60_000),
});
const skipped = (iso: string): LoggedSlot => ({
  scheduleId: 's1',
  scheduledFor: new Date(iso),
  status: 'SKIPPED',
  takenAt: null,
});

const day = (date: string, status: DayAdherence['status']): DayAdherence => ({
  date,
  status,
  due: 0,
  taken: 0,
  onTime: 0,
  skipped: 0,
  missed: 0,
  pending: 0,
  rate: null,
});

describe('computeAdherence', () => {
  it('tallies taken, late, skipped, missed and pending doses per day', () => {
    const report = computeAdherence({
      rules: [rule],
      logs: [
        taken('2026-12-20T08:00:00Z'),
        taken('2026-12-20T20:00:00Z', 90), // late
        taken('2026-12-21T08:00:00Z'),
        skipped('2026-12-21T20:00:00Z'),
        taken('2026-12-22T08:00:00Z'),
      ],
      from: '2026-12-20',
      to: '2026-12-22',
      now: new Date('2026-12-22T20:30:00Z'), // the evening dose is still in its window
      zone: 'UTC',
      graceMinutes: 60,
    });
    expect(report.days.map((d) => d.status)).toEqual(['complete', 'partial', 'pending']);
    expect(report.totals).toEqual({
      due: 5,
      taken: 4,
      onTime: 3,
      skipped: 1,
      missed: 0,
      pending: 1,
      rate: 0.8,
    });
    expect(report.byMedication.m1!.rate).toBe(0.8);
  });

  it('counts unanswered past doses as missed and ignores future ones', () => {
    const report = computeAdherence({
      rules: [rule],
      logs: [],
      from: '2026-12-22',
      to: '2026-12-23',
      now: new Date('2026-12-23T12:00:00Z'),
      zone: 'UTC',
      graceMinutes: 60,
    });
    expect(report.totals).toMatchObject({ due: 3, missed: 3, taken: 0, rate: 0 });
    expect(report.days.map((d) => d.status)).toEqual(['missed', 'missed']);
  });

  it('reports nothing due before a schedule starts', () => {
    const report = computeAdherence({
      rules: [{ ...rule, startDate: '2026-12-23' }],
      logs: [],
      from: '2026-12-21',
      to: '2026-12-22',
      now: new Date('2026-12-23T00:00:00Z'),
      zone: 'UTC',
      graceMinutes: 60,
    });
    expect(report.totals.rate).toBeNull();
    expect(report.days.every((d) => d.status === 'none')).toBe(true);
  });

  it('computes the current streak across days', () => {
    const logs = ['2026-12-20', '2026-12-21', '2026-12-22'].flatMap((d) => [
      taken(`${d}T08:00:00Z`),
      taken(`${d}T20:00:00Z`),
    ]);
    const report = computeAdherence({
      rules: [rule],
      logs,
      from: '2026-12-19',
      to: '2026-12-23',
      now: new Date('2026-12-23T07:30:00Z'),
      zone: 'UTC',
      graceMinutes: 60,
    });
    expect(report.currentStreak).toBe(3);
    expect(report.longestStreak).toBe(3);
  });
});

describe('dayStatus', () => {
  it('classifies tallies', () => {
    const t = { due: 0, taken: 0, onTime: 0, skipped: 0, missed: 0, pending: 0, rate: null };
    expect(dayStatus(t)).toBe('none');
    expect(dayStatus({ ...t, pending: 1 })).toBe('pending');
    expect(dayStatus({ ...t, due: 2, taken: 2 })).toBe('complete');
    expect(dayStatus({ ...t, due: 2, taken: 2, pending: 1 })).toBe('pending');
    expect(dayStatus({ ...t, due: 2, taken: 1 })).toBe('partial');
    expect(dayStatus({ ...t, due: 2, taken: 0 })).toBe('missed');
  });
});

describe('streaks', () => {
  it('skips days with nothing due and does not break on a pending today', () => {
    const days = [
      day('2026-12-18', 'missed'),
      day('2026-12-19', 'complete'),
      day('2026-12-20', 'none'),
      day('2026-12-21', 'complete'),
      day('2026-12-22', 'complete'),
      day('2026-12-23', 'pending'),
    ];
    expect(streaks(days)).toEqual({ current: 3, longest: 3 });
  });

  it('resets on a partial day and keeps the longest run', () => {
    const days = [
      day('2026-12-19', 'complete'),
      day('2026-12-20', 'complete'),
      day('2026-12-21', 'partial'),
      day('2026-12-22', 'complete'),
    ];
    expect(streaks(days)).toEqual({ current: 1, longest: 2 });
  });
});

describe('windowStart', () => {
  it('returns the first day of an inclusive window', () => {
    expect(windowStart('2026-12-23', 7)).toBe('2026-12-17');
    expect(windowStart('2026-12-23', 1)).toBe('2026-12-23');
  });
});
