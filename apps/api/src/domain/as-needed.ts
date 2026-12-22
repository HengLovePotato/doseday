import { DomainError } from './errors.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface AsNeededCheck {
  allowed: boolean;
  /** Doses taken in the 24 hours before `at`. */
  takenInLast24h: number;
  /** Earliest instant the next dose would be within both limits; null when allowed now. */
  nextAllowedAt: Date | null;
  reason: 'AS_NEEDED_TOO_SOON' | 'AS_NEEDED_DAILY_LIMIT' | null;
}

/**
 * As-needed (PRN) limits: at most `maxPerDay` doses in any rolling 24 hours and at least
 * `minHoursBetween` hours since the previous dose. `takenTimes` are earlier taken doses.
 */
export function checkAsNeeded(args: {
  maxPerDay: number;
  minHoursBetween: number;
  takenTimes: Date[];
  at: Date;
}): AsNeededCheck {
  const at = args.at.getTime();
  const before = args.takenTimes
    .map((t) => t.getTime())
    .filter((t) => t <= at)
    .sort((a, b) => a - b);
  const window = before.filter((t) => t > at - DAY);

  let nextAllowed = at;
  let reason: AsNeededCheck['reason'] = null;

  const last = before.at(-1);
  if (last !== undefined && args.minHoursBetween > 0) {
    const gapEnds = last + args.minHoursBetween * HOUR;
    if (gapEnds > at) {
      nextAllowed = gapEnds;
      reason = 'AS_NEEDED_TOO_SOON';
    }
  }
  if (window.length >= args.maxPerDay) {
    // The oldest doses must age out of the 24-hour window until one more fits.
    const freesUp = window[window.length - args.maxPerDay]! + DAY;
    if (freesUp > nextAllowed) nextAllowed = freesUp;
    reason = 'AS_NEEDED_DAILY_LIMIT';
  }
  const allowed = reason === null;
  return {
    allowed,
    takenInLast24h: window.length,
    nextAllowedAt: allowed ? null : new Date(nextAllowed),
    reason,
  };
}

export function assertAsNeededAllowed(check: AsNeededCheck): void {
  if (check.allowed) return;
  if (check.nextAllowedAt === null) {
    throw new DomainError(
      check.reason ?? 'AS_NEEDED_TOO_SOON',
      'This dose would break the limits for a dose logged later. Check the time.',
      { takenInLast24h: check.takenInLast24h },
    );
  }
  const when = check.nextAllowedAt.toISOString();
  if (check.reason === 'AS_NEEDED_DAILY_LIMIT') {
    throw new DomainError(
      'AS_NEEDED_DAILY_LIMIT',
      'The 24-hour limit for this medication has been reached.',
      { nextAllowedAt: when, takenInLast24h: check.takenInLast24h },
    );
  }
  throw new DomainError('AS_NEEDED_TOO_SOON', 'It is too soon since the last dose.', {
    nextAllowedAt: when,
    takenInLast24h: check.takenInLast24h,
  });
}

/**
 * Checks a new as-needed dose at `at` against the limits, including doses logged *after* it (a
 * back-dated entry must not push a later dose over the limit either).
 */
export function checkAsNeededInsert(args: {
  maxPerDay: number;
  minHoursBetween: number;
  existing: Date[];
  at: Date;
}): AsNeededCheck {
  const own = checkAsNeeded({ ...args, takenTimes: args.existing });
  if (!own.allowed) return own;
  const at = args.at.getTime();
  const later = args.existing.filter((t) => t.getTime() > at && t.getTime() <= at + DAY);
  for (const dose of later) {
    const others = [...args.existing.filter((t) => t !== dose), args.at];
    const check = checkAsNeeded({ ...args, takenTimes: others, at: dose });
    if (!check.allowed) {
      return {
        allowed: false,
        takenInLast24h: own.takenInLast24h,
        nextAllowedAt: null,
        reason: check.reason,
      };
    }
  }
  return own;
}
