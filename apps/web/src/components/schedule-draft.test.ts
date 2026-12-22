import { describe, expect, it } from 'vitest';
import { draftToInput, emptyDraft } from './schedule-draft';

describe('draftToInput', () => {
  it('builds a daily payload with sorted, unique times', () => {
    const { input, errors } = draftToInput({
      ...emptyDraft(),
      times: ['20:00', '08:00', '08:00'],
      instructions: '  With food ',
    });
    expect(errors).toEqual({});
    expect(input).toEqual({
      kind: 'DAILY',
      doseAmount: 1,
      endDate: null,
      instructions: 'With food',
      times: ['08:00', '20:00'],
    });
  });

  it('requires weekdays, a valid interval and a dose amount', () => {
    expect(
      draftToInput({ ...emptyDraft(), kind: 'WEEKLY', daysOfWeek: [] }).errors.daysOfWeek,
    ).toBeDefined();
    expect(
      draftToInput({ ...emptyDraft(), kind: 'INTERVAL', intervalDays: '1' }).errors.intervalDays,
    ).toBeDefined();
    expect(draftToInput({ ...emptyDraft(), doseAmount: '0' }).errors.doseAmount).toBeDefined();
    expect(draftToInput({ ...emptyDraft(), times: [] }).errors.times).toBeDefined();
  });

  it('builds an as-needed payload without times', () => {
    const { input } = draftToInput({
      ...emptyDraft(),
      kind: 'AS_NEEDED',
      maxPerDay: '3',
      minHoursBetween: '',
    });
    expect(input).toMatchObject({ kind: 'AS_NEEDED', maxPerDay: 3, minHoursBetween: 0 });
    expect(input).not.toHaveProperty('times');
    expect(
      draftToInput({ ...emptyDraft(), kind: 'AS_NEEDED', maxPerDay: '30' }).errors.maxPerDay,
    ).toBeDefined();
  });

  it('rejects an end date before the start date', () => {
    expect(
      draftToInput({ ...emptyDraft('2026-12-10'), endDate: '2026-12-01' }).errors.endDate,
    ).toBeDefined();
  });
});
