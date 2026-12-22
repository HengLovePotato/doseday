import { describe, expect, it } from 'vitest';
import { DomainError } from './errors.js';
import {
  type ScheduleRule,
  findOccurrence,
  normaliseSchedule,
  occurrencesForDates,
  occurrencesOn,
  occursOn,
  plannedUnitsOn,
} from './schedule.js';

const base: ScheduleRule = {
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

describe('occursOn', () => {
  it('runs every day for DAILY within the start and end dates', () => {
    const rule = { ...base, endDate: '2026-12-10' };
    expect(occursOn(rule, '2026-11-30')).toBe(false);
    expect(occursOn(rule, '2026-12-01')).toBe(true);
    expect(occursOn(rule, '2026-12-10')).toBe(true);
    expect(occursOn(rule, '2026-12-11')).toBe(false);
  });

  it('runs only on the chosen ISO weekdays for WEEKLY', () => {
    const rule: ScheduleRule = { ...base, kind: 'WEEKLY', daysOfWeek: [1, 4] }; // Mon, Thu
    expect(occursOn(rule, '2026-12-21')).toBe(true); // Monday
    expect(occursOn(rule, '2026-12-22')).toBe(false); // Tuesday
    expect(occursOn(rule, '2026-12-24')).toBe(true); // Thursday
  });

  it('counts INTERVAL days from the start date', () => {
    const rule: ScheduleRule = { ...base, kind: 'INTERVAL', intervalDays: 3 };
    expect(occursOn(rule, '2026-12-01')).toBe(true);
    expect(occursOn(rule, '2026-12-02')).toBe(false);
    expect(occursOn(rule, '2026-12-04')).toBe(true);
    expect(occursOn(rule, '2026-12-31')).toBe(true);
  });

  it('never has fixed doses for AS_NEEDED', () => {
    expect(occursOn({ ...base, kind: 'AS_NEEDED', times: [] }, '2026-12-05')).toBe(false);
  });
});

describe('occurrencesOn', () => {
  it('turns local times into UTC instants in the user zone', () => {
    const [morning, evening] = occurrencesOn(base, '2026-12-23', 'Asia/Kuala_Lumpur');
    expect(morning!.at.toISOString()).toBe('2026-12-23T00:00:00.000Z');
    expect(evening!.at.toISOString()).toBe('2026-12-23T12:00:00.000Z');
    expect(morning!.amount).toBe(1);
  });

  it('keeps the wall-clock time across a daylight-saving change', () => {
    const rule = { ...base, times: ['08:00'], startDate: '2026-01-01' };
    const before = occurrencesOn(rule, '2026-03-28', 'Europe/London')[0]!;
    const after = occurrencesOn(rule, '2026-03-30', 'Europe/London')[0]!;
    expect(before.at.toISOString()).toBe('2026-03-28T08:00:00.000Z');
    expect(after.at.toISOString()).toBe('2026-03-30T07:00:00.000Z');
  });

  it('moves a time that does not exist on the spring-forward day', () => {
    const rule = { ...base, times: ['01:30'], startDate: '2026-01-01' };
    const gap = occurrencesOn(rule, '2026-03-29', 'Europe/London')[0]!;
    expect(gap.at.toISOString()).toBe('2026-03-29T01:30:00.000Z'); // 02:30 BST
  });
});

describe('occurrencesForDates', () => {
  it('merges schedules in time order', () => {
    const other: ScheduleRule = { ...base, id: 's2', medicationId: 'm2', times: ['12:00'] };
    const list = occurrencesForDates([base, other], ['2026-12-05'], 'UTC');
    expect(list.map((o) => o.time)).toEqual(['08:00', '12:00', '20:00']);
  });
});

describe('findOccurrence', () => {
  it('matches a slot by its exact instant and rejects anything else', () => {
    const at = new Date('2026-12-05T08:00:00Z');
    expect(findOccurrence(base, at, 'UTC', ['2026-12-05'])?.time).toBe('08:00');
    expect(
      findOccurrence(base, new Date('2026-12-05T08:01:00Z'), 'UTC', ['2026-12-05']),
    ).toBeNull();
  });
});

describe('plannedUnitsOn', () => {
  it('multiplies times by the dose amount', () => {
    expect(plannedUnitsOn({ ...base, doseAmount: 2.5 }, '2026-12-05')).toBe(5);
    expect(plannedUnitsOn(base, '2026-11-01')).toBe(0);
  });
});

describe('normaliseSchedule', () => {
  it('sorts and de-duplicates times and clears fields of other kinds', () => {
    expect(
      normaliseSchedule({
        kind: 'DAILY',
        times: ['20:00', '08:00', '08:00'],
        daysOfWeek: [3],
        intervalDays: 4,
        startDate: '2026-12-01',
      }),
    ).toEqual({
      times: ['08:00', '20:00'],
      daysOfWeek: [],
      intervalDays: null,
      maxPerDay: null,
      minHoursBetween: null,
    });
  });

  it('requires weekdays for WEEKLY and a 2–365 interval for INTERVAL', () => {
    expect(() =>
      normaliseSchedule({ kind: 'WEEKLY', times: ['09:00'], startDate: '2026-12-01' }),
    ).toThrow(DomainError);
    expect(() =>
      normaliseSchedule({
        kind: 'INTERVAL',
        times: ['09:00'],
        intervalDays: 1,
        startDate: '2026-12-01',
      }),
    ).toThrow(/2–365/);
    expect(
      normaliseSchedule({
        kind: 'WEEKLY',
        times: ['09:00'],
        daysOfWeek: [7, 1, 7],
        startDate: '2026-12-01',
      }).daysOfWeek,
    ).toEqual([1, 7]);
  });

  it('rejects malformed times, missing times and end dates before the start', () => {
    expect(() =>
      normaliseSchedule({ kind: 'DAILY', times: ['24:00'], startDate: '2026-12-01' }),
    ).toThrow(/HH:MM/);
    expect(() => normaliseSchedule({ kind: 'DAILY', times: [], startDate: '2026-12-01' })).toThrow(
      /at least one/,
    );
    expect(() =>
      normaliseSchedule({
        kind: 'DAILY',
        times: ['08:00'],
        startDate: '2026-12-02',
        endDate: '2026-12-01',
      }),
    ).toThrow(/before the start/);
  });

  it('requires a daily maximum for AS_NEEDED and drops times', () => {
    expect(() => normaliseSchedule({ kind: 'AS_NEEDED', startDate: '2026-12-01' })).toThrow(
      /maximum/,
    );
    expect(
      normaliseSchedule({
        kind: 'AS_NEEDED',
        times: ['08:00'],
        maxPerDay: 4,
        minHoursBetween: 6,
        startDate: '2026-12-01',
      }),
    ).toEqual({
      times: [],
      daysOfWeek: [],
      intervalDays: null,
      maxPerDay: 4,
      minHoursBetween: 6,
    });
  });
});
