import { DomainError } from './errors.js';
import { type IsoDate, addDays, localDateOf } from './dates.js';

/**
 * What a scheduled slot looks like right now. `taken_late` is a taken dose logged after the grace
 * window; `missed` is a past slot nobody answered once its grace window ran out.
 */
export type SlotStatus = 'upcoming' | 'due' | 'taken' | 'taken_late' | 'skipped' | 'missed';

/** Slots become "due" this many minutes before their time. */
export const DUE_LEAD_MINUTES = 60;
/** Doses can be back-filled for this many days, today included. */
export const BACKFILL_DAYS = 30;

export interface SlotLog {
  status: 'TAKEN' | 'SKIPPED';
  takenAt: Date | null;
}

export function slotStatus(args: {
  at: Date;
  log: SlotLog | null;
  now: Date;
  graceMinutes: number;
}): SlotStatus {
  const { at, log, now, graceMinutes } = args;
  const graceEnds = at.getTime() + graceMinutes * 60_000;
  if (log?.status === 'SKIPPED') return 'skipped';
  if (log?.status === 'TAKEN') {
    return log.takenAt && log.takenAt.getTime() > graceEnds ? 'taken_late' : 'taken';
  }
  if (now.getTime() > graceEnds) return 'missed';
  if (now.getTime() >= at.getTime() - DUE_LEAD_MINUTES * 60_000) return 'due';
  return 'upcoming';
}

export type SlotAction = 'take' | 'skip' | 'undo';
export type LogState = 'TAKEN' | 'SKIPPED' | null;

/**
 * The dose state machine. A slot with no log can be taken or skipped; a skipped slot can still be
 * taken; anything logged can be undone. Taken → skipped must go through undo so the stock change
 * is reversed explicitly.
 */
export function transition(current: LogState, action: SlotAction): LogState {
  switch (action) {
    case 'take':
      if (current === 'TAKEN')
        throw new DomainError('ALREADY_TAKEN', 'This dose is already marked as taken.');
      return 'TAKEN';
    case 'skip':
      if (current === 'SKIPPED')
        throw new DomainError('ALREADY_SKIPPED', 'This dose is already skipped.');
      if (current === 'TAKEN') {
        throw new DomainError(
          'UNDO_FIRST',
          'This dose is marked as taken. Undo it before skipping.',
        );
      }
      return 'SKIPPED';
    case 'undo':
      if (current === null)
        throw new DomainError('NOTHING_TO_UNDO', 'Nothing has been logged for this dose.');
      return null;
  }
}

/** A slot can be logged from today back to BACKFILL_DAYS ago (in the user's zone), never ahead. */
export function assertLoggable(slotDate: IsoDate, zone: string, now: Date): void {
  const today = localDateOf(now, zone);
  if (slotDate > today) {
    throw new DomainError('SLOT_IN_FUTURE', 'Doses for future days cannot be logged yet.');
  }
  if (slotDate <= addDays(today, -BACKFILL_DAYS)) {
    throw new DomainError(
      'SLOT_TOO_OLD',
      `Doses older than ${BACKFILL_DAYS} days cannot be changed.`,
    );
  }
}
