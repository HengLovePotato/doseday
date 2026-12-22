import { describe, expect, it } from 'vitest';
import { assertAsNeededAllowed, checkAsNeeded, checkAsNeededInsert } from './as-needed.js';

const t = (iso: string) => new Date(`2026-12-23T${iso}:00Z`);

describe('checkAsNeeded', () => {
  it('allows the first dose', () => {
    expect(
      checkAsNeeded({ maxPerDay: 4, minHoursBetween: 4, takenTimes: [], at: t('08:00') }),
    ).toEqual({
      allowed: true,
      takenInLast24h: 0,
      nextAllowedAt: null,
      reason: null,
    });
  });

  it('enforces the minimum gap since the previous dose', () => {
    const check = checkAsNeeded({
      maxPerDay: 4,
      minHoursBetween: 4,
      takenTimes: [t('08:00')],
      at: t('10:30'),
    });
    expect(check.allowed).toBe(false);
    expect(check.reason).toBe('AS_NEEDED_TOO_SOON');
    expect(check.nextAllowedAt?.toISOString()).toBe('2026-12-23T12:00:00.000Z');
    expect(
      checkAsNeeded({ maxPerDay: 4, minHoursBetween: 4, takenTimes: [t('08:00')], at: t('12:00') })
        .allowed,
    ).toBe(true);
  });

  it('enforces the rolling 24-hour maximum and says when a slot frees up', () => {
    const taken = [new Date('2026-12-22T09:00:00Z'), t('01:00'), t('07:00')];
    const check = checkAsNeeded({
      maxPerDay: 3,
      minHoursBetween: 0,
      takenTimes: taken,
      at: t('08:00'),
    });
    expect(check.reason).toBe('AS_NEEDED_DAILY_LIMIT');
    expect(check.takenInLast24h).toBe(3);
    expect(check.nextAllowedAt?.toISOString()).toBe('2026-12-23T09:00:00.000Z');
  });

  it('ignores doses older than 24 hours and doses after the instant checked', () => {
    const taken = [new Date('2026-12-22T07:59:00Z'), t('09:00')];
    const check = checkAsNeeded({
      maxPerDay: 1,
      minHoursBetween: 0,
      takenTimes: taken,
      at: t('08:00'),
    });
    expect(check).toMatchObject({ allowed: true, takenInLast24h: 0 });
  });

  it('reports the later of the two limits when both apply', () => {
    const taken = [t('02:00'), t('06:00')];
    const check = checkAsNeeded({
      maxPerDay: 2,
      minHoursBetween: 8,
      takenTimes: taken,
      at: t('07:00'),
    });
    expect(check.reason).toBe('AS_NEEDED_DAILY_LIMIT');
    expect(check.nextAllowedAt?.toISOString()).toBe('2026-12-24T02:00:00.000Z');
  });
});

describe('assertAsNeededAllowed', () => {
  it('throws a domain error carrying the next allowed time', () => {
    const check = checkAsNeeded({
      maxPerDay: 4,
      minHoursBetween: 4,
      takenTimes: [t('08:00')],
      at: t('09:00'),
    });
    expect(() => assertAsNeededAllowed(check)).toThrow(
      expect.objectContaining({
        code: 'AS_NEEDED_TOO_SOON',
        details: expect.objectContaining({ nextAllowedAt: '2026-12-23T12:00:00.000Z' }),
      }),
    );
  });
});

describe('checkAsNeededInsert', () => {
  it('rejects a back-dated dose that would sit too close to a later dose', () => {
    const check = checkAsNeededInsert({
      maxPerDay: 4,
      minHoursBetween: 4,
      existing: [t('12:00')],
      at: t('10:00'),
    });
    expect(check).toMatchObject({
      allowed: false,
      reason: 'AS_NEEDED_TOO_SOON',
      nextAllowedAt: null,
    });
    expect(() => assertAsNeededAllowed(check)).toThrow(/logged later/);
  });

  it('rejects a back-dated dose that pushes a later 24-hour window over the maximum', () => {
    const existing = [t('09:00'), t('15:00')];
    const check = checkAsNeededInsert({
      maxPerDay: 2,
      minHoursBetween: 0,
      existing,
      at: new Date('2026-12-22T20:00:00Z'),
    });
    expect(check).toMatchObject({ allowed: false, reason: 'AS_NEEDED_DAILY_LIMIT' });
  });

  it('accepts a back-dated dose that fits around later ones', () => {
    const check = checkAsNeededInsert({
      maxPerDay: 4,
      minHoursBetween: 4,
      existing: [t('16:00')],
      at: t('10:00'),
    });
    expect(check.allowed).toBe(true);
  });
});
