import { describe, expect, it } from 'vitest';
import { assertLoggable, slotStatus, transition } from './dose-status.js';

const at = new Date('2026-12-23T08:00:00Z');
const minutes = (m: number) => new Date(at.getTime() + m * 60_000);

describe('slotStatus', () => {
  it('is upcoming more than an hour ahead and due from an hour before', () => {
    expect(slotStatus({ at, log: null, now: minutes(-61), graceMinutes: 60 })).toBe('upcoming');
    expect(slotStatus({ at, log: null, now: minutes(-60), graceMinutes: 60 })).toBe('due');
    expect(slotStatus({ at, log: null, now: minutes(60), graceMinutes: 60 })).toBe('due');
  });

  it('becomes missed once the grace window ends', () => {
    expect(slotStatus({ at, log: null, now: minutes(61), graceMinutes: 60 })).toBe('missed');
    expect(slotStatus({ at, log: null, now: minutes(1), graceMinutes: 0 })).toBe('missed');
  });

  it('separates on-time and late taken doses', () => {
    const now = minutes(500);
    expect(
      slotStatus({ at, log: { status: 'TAKEN', takenAt: minutes(-30) }, now, graceMinutes: 60 }),
    ).toBe('taken');
    expect(
      slotStatus({ at, log: { status: 'TAKEN', takenAt: minutes(60) }, now, graceMinutes: 60 }),
    ).toBe('taken');
    expect(
      slotStatus({ at, log: { status: 'TAKEN', takenAt: minutes(61) }, now, graceMinutes: 60 }),
    ).toBe('taken_late');
  });

  it('reports skipped doses as skipped whatever the time', () => {
    expect(
      slotStatus({
        at,
        log: { status: 'SKIPPED', takenAt: null },
        now: minutes(-500),
        graceMinutes: 60,
      }),
    ).toBe('skipped');
  });
});

describe('transition', () => {
  it('allows take and skip from nothing, and take after skip', () => {
    expect(transition(null, 'take')).toBe('TAKEN');
    expect(transition(null, 'skip')).toBe('SKIPPED');
    expect(transition('SKIPPED', 'take')).toBe('TAKEN');
  });

  it('allows undo of anything logged', () => {
    expect(transition('TAKEN', 'undo')).toBeNull();
    expect(transition('SKIPPED', 'undo')).toBeNull();
  });

  it('rejects repeats, skip-after-take and undo of nothing with specific codes', () => {
    expect(() => transition('TAKEN', 'take')).toThrow(
      expect.objectContaining({ code: 'ALREADY_TAKEN' }),
    );
    expect(() => transition('SKIPPED', 'skip')).toThrow(
      expect.objectContaining({ code: 'ALREADY_SKIPPED' }),
    );
    expect(() => transition('TAKEN', 'skip')).toThrow(
      expect.objectContaining({ code: 'UNDO_FIRST' }),
    );
    expect(() => transition(null, 'undo')).toThrow(
      expect.objectContaining({ code: 'NOTHING_TO_UNDO' }),
    );
  });
});

describe('assertLoggable', () => {
  const now = new Date('2026-12-23T01:00:00Z'); // 09:00 on the 23rd in Kuala Lumpur, still the 22nd in New York

  it('uses the user zone to decide what today is', () => {
    expect(() => assertLoggable('2026-12-23', 'Asia/Kuala_Lumpur', now)).not.toThrow();
    expect(() => assertLoggable('2026-12-23', 'America/New_York', now)).toThrow(
      expect.objectContaining({ code: 'SLOT_IN_FUTURE' }),
    );
  });

  it('allows back-filling up to 30 days including today', () => {
    expect(() => assertLoggable('2026-11-24', 'UTC', now)).not.toThrow();
    expect(() => assertLoggable('2026-11-23', 'UTC', now)).toThrow(
      expect.objectContaining({ code: 'SLOT_TOO_OLD' }),
    );
  });
});
