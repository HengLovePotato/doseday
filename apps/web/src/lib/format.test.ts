import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysUntil,
  describeSchedule,
  formatDate,
  formatWhen,
  partOfDay,
  percent,
  quantity,
  refillSummary,
} from './format';

const base = {
  times: ['08:00'],
  daysOfWeek: [],
  intervalDays: null,
  maxPerDay: null,
  minHoursBetween: null,
};

describe('describeSchedule', () => {
  it('describes each kind of schedule in plain words', () => {
    expect(describeSchedule({ ...base, kind: 'DAILY', times: ['08:00', '20:00'] })).toBe(
      'Twice daily at 08:00 and 20:00',
    );
    expect(describeSchedule({ ...base, kind: 'DAILY', times: ['08:00', '14:00', '20:00'] })).toBe(
      '3 times daily at 08:00, 14:00 and 20:00',
    );
    expect(describeSchedule({ ...base, kind: 'WEEKLY', daysOfWeek: [4, 1] })).toBe(
      'Mon and Thu at 08:00',
    );
    expect(describeSchedule({ ...base, kind: 'WEEKLY', daysOfWeek: [1, 2, 3, 4, 5] })).toBe(
      'Weekdays at 08:00',
    );
    expect(describeSchedule({ ...base, kind: 'INTERVAL', intervalDays: 3 })).toBe(
      'Every 3 days at 08:00',
    );
    expect(
      describeSchedule({ ...base, kind: 'AS_NEEDED', times: [], maxPerDay: 4, minHoursBetween: 6 }),
    ).toBe('As needed · max 4 in 24 h · 6 h apart');
  });
});

describe('quantity', () => {
  it('pluralises counted units but not measures', () => {
    expect(quantity(1, 'tablet')).toBe('1 tablet');
    expect(quantity(2, 'tablet')).toBe('2 tablets');
    expect(quantity(2.5, 'ml')).toBe('2.5 ml');
    expect(quantity(0.33333, 'capsule')).toBe('0.33 capsules');
  });
});

describe('dates and times', () => {
  it('formats and shifts ISO dates without time-zone surprises', () => {
    expect(formatDate('2026-12-23')).toBe('Wed 23 Dec');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysUntil('2026-12-23', '2027-01-02')).toBe(10);
  });

  it('says today / tomorrow relative to the user zone', () => {
    expect(formatWhen('2026-12-23T06:30:00Z', 'Asia/Kuala_Lumpur', '2026-12-23')).toBe(
      'today 14:30',
    );
    expect(formatWhen('2026-12-23T18:00:00Z', 'Asia/Kuala_Lumpur', '2026-12-23')).toBe(
      'tomorrow 02:00',
    );
  });

  it('buckets times into parts of the day', () => {
    expect(['06:00', '12:00', '18:30', '23:00', '02:00'].map(partOfDay)).toEqual([
      'Morning',
      'Afternoon',
      'Evening',
      'Night',
      'Night',
    ]);
  });
});

describe('summaries', () => {
  it('formats rates and refill forecasts', () => {
    expect(percent(null)).toBe('—');
    expect(percent(0.876)).toBe('88%');
    expect(refillSummary(null)).toBe('Archived');
    expect(
      refillSummary({
        stock: 0,
        dailyUse: 2,
        daysLeft: 0,
        runsOutOn: '2026-12-23',
        refillBy: '2026-12-23',
        status: 'out',
      }),
    ).toBe('Out of stock');
    expect(
      refillSummary({
        stock: 20,
        dailyUse: 2,
        daysLeft: 10,
        runsOutOn: '2027-01-02',
        refillBy: '2026-12-26',
        status: 'soon',
      }),
    ).toBe('Refill by Sat 26 Dec · lasts 10 days');
    expect(
      refillSummary({
        stock: 9000,
        dailyUse: 1,
        daysLeft: null,
        runsOutOn: null,
        refillBy: null,
        status: 'ok',
      }),
    ).toBe('More than a year of stock');
  });
});
