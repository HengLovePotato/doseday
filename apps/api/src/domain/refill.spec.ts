import { describe, expect, it } from 'vitest';
import { forecastRefill } from './refill.js';
import type { ScheduleRule } from './schedule.js';

const daily: ScheduleRule = {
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

describe('forecastRefill', () => {
  it('finds the run-out and refill-by dates for a twice-daily medicine', () => {
    const f = forecastRefill({
      stock: 20,
      refillLeadDays: 7,
      rules: [daily],
      today: '2026-12-23',
      remainingToday: 2,
      asNeededPerDay: 0,
    });
    // 20 tablets cover 23rd–1st Jan (10 days × 2); the 2nd of January is the first uncovered day.
    expect(f).toEqual({
      stock: 20,
      dailyUse: 2,
      daysLeft: 10,
      runsOutOn: '2027-01-02',
      refillBy: '2026-12-26',
      status: 'soon',
    });
  });

  it('counts only the doses still left today', () => {
    const f = forecastRefill({
      stock: 3,
      refillLeadDays: 0,
      rules: [daily],
      today: '2026-12-23',
      remainingToday: 1,
      asNeededPerDay: 0,
    });
    expect(f.runsOutOn).toBe('2026-12-25');
  });

  it('says refill now when the lead time has already started', () => {
    const f = forecastRefill({
      stock: 6,
      refillLeadDays: 7,
      rules: [daily],
      today: '2026-12-23',
      remainingToday: 2,
      asNeededPerDay: 0,
    });
    expect(f).toMatchObject({ daysLeft: 3, refillBy: '2026-12-23', status: 'refill_now' });
  });

  it('reports out of stock when today cannot be covered', () => {
    expect(
      forecastRefill({
        stock: 0,
        refillLeadDays: 7,
        rules: [daily],
        today: '2026-12-23',
        remainingToday: 2,
        asNeededPerDay: 0,
      }).status,
    ).toBe('out');
    expect(
      forecastRefill({
        stock: 1,
        refillLeadDays: 0,
        rules: [daily],
        today: '2026-12-23',
        remainingToday: 2,
        asNeededPerDay: 0,
      }).status,
    ).toBe('out');
  });

  it('respects schedule end dates and weekly patterns', () => {
    const course = { ...daily, endDate: '2026-12-27' };
    expect(
      forecastRefill({
        stock: 100,
        refillLeadDays: 7,
        rules: [course],
        today: '2026-12-23',
        remainingToday: 2,
        asNeededPerDay: 0,
      }),
    ).toMatchObject({
      runsOutOn: null,
      status: 'ok',
    });
    const weekly: ScheduleRule = { ...daily, kind: 'WEEKLY', times: ['09:00'], daysOfWeek: [1] };
    const f = forecastRefill({
      stock: 4,
      refillLeadDays: 7,
      rules: [weekly],
      today: '2026-12-23',
      remainingToday: 0,
      asNeededPerDay: 0,
    });
    expect(f.runsOutOn).toBe('2027-01-25'); // the fifth Monday
    expect(f.dailyUse).toBe(0.14);
  });

  it('adds the as-needed average and handles fractional doses exactly', () => {
    const half = { ...daily, times: ['08:00'], doseAmount: 0.5 };
    const f = forecastRefill({
      stock: 3,
      refillLeadDays: 1,
      rules: [half],
      today: '2026-12-23',
      remainingToday: 0.5,
      asNeededPerDay: 0.5,
    });
    expect(f.dailyUse).toBe(1);
    expect(f.runsOutOn).toBe('2026-12-26');
  });

  it('has nothing to forecast without timed doses or as-needed use', () => {
    const prn: ScheduleRule = {
      ...daily,
      kind: 'AS_NEEDED',
      times: [],
      maxPerDay: 4,
      minHoursBetween: 4,
    };
    expect(
      forecastRefill({
        stock: 10,
        refillLeadDays: 7,
        rules: [prn],
        today: '2026-12-23',
        remainingToday: 0,
        asNeededPerDay: 0,
      }).status,
    ).toBe('no_schedule');
  });
});
