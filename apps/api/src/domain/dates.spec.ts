import { describe, expect, it } from 'vitest';
import {
  addDays,
  dateFromDb,
  dateRange,
  dateToDb,
  daysBetween,
  isIsoDate,
  isValidTimezone,
  isoWeekday,
  todayIn,
} from './dates.js';
import { round2, toHundredths } from './money.js';

describe('dates', () => {
  it('validates zones and ISO dates', () => {
    expect(isValidTimezone('Asia/Kuala_Lumpur')).toBe(true);
    expect(isValidTimezone('Mars/Olympus')).toBe(false);
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('26-2-3')).toBe(false);
  });

  it('computes today in a zone', () => {
    const now = new Date('2026-12-22T20:00:00Z');
    expect(todayIn('UTC', now)).toBe('2026-12-22');
    expect(todayIn('Asia/Kuala_Lumpur', now)).toBe('2026-12-23');
  });

  it('does calendar arithmetic across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-23', '2027-01-02')).toBe(10);
    expect(dateRange('2026-12-30', '2027-01-01')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
    expect(isoWeekday('2026-12-27')).toBe(7);
  });

  it('round-trips Postgres DATE values', () => {
    expect(dateFromDb(dateToDb('2026-12-23'))).toBe('2026-12-23');
  });
});

describe('money', () => {
  it('works in hundredths', () => {
    expect(toHundredths('0.1') + toHundredths(0.2)).toBe(30);
    expect(round2(1 / 3)).toBe(0.33);
  });
});
