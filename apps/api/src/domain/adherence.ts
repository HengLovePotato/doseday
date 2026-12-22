import { type IsoDate, addDays, dateRange } from './dates.js';
import { type SlotLog, type SlotStatus, slotStatus } from './dose-status.js';
import { type Occurrence, type ScheduleRule, occurrencesForDates } from './schedule.js';

export interface LoggedSlot extends SlotLog {
  scheduleId: string;
  scheduledFor: Date;
}

/** none: nothing was due · pending: doses still in their window · complete: every due dose taken. */
export type DayStatus = 'none' | 'pending' | 'complete' | 'partial' | 'missed';

export interface Tally {
  /** Due doses that are settled: taken, skipped or missed. */
  due: number;
  taken: number;
  onTime: number;
  skipped: number;
  missed: number;
  /** Doses still inside their grace window with nothing logged. Not counted in `due`. */
  pending: number;
  /** taken / due, or null when nothing was due. */
  rate: number | null;
}

export interface DayAdherence extends Tally {
  date: IsoDate;
  status: DayStatus;
}

export interface AdherenceReport {
  from: IsoDate;
  to: IsoDate;
  totals: Tally;
  days: DayAdherence[];
  byMedication: Record<string, Tally>;
  currentStreak: number;
  longestStreak: number;
}

function emptyTally(): Tally {
  return { due: 0, taken: 0, onTime: 0, skipped: 0, missed: 0, pending: 0, rate: null };
}

function add(tally: Tally, status: SlotStatus | 'future'): void {
  switch (status) {
    case 'taken':
      tally.due += 1;
      tally.taken += 1;
      tally.onTime += 1;
      break;
    case 'taken_late':
      tally.due += 1;
      tally.taken += 1;
      break;
    case 'skipped':
      tally.due += 1;
      tally.skipped += 1;
      break;
    case 'missed':
      tally.due += 1;
      tally.missed += 1;
      break;
    case 'due':
      tally.pending += 1;
      break;
    case 'upcoming':
    case 'future':
      break;
  }
}

function finish(tally: Tally): Tally {
  tally.rate = tally.due === 0 ? null : Math.round((tally.taken / tally.due) * 1000) / 1000;
  return tally;
}

export function dayStatus(t: Tally): DayStatus {
  if (t.due === 0) return t.pending > 0 ? 'pending' : 'none';
  if (t.taken === t.due) return t.pending > 0 ? 'pending' : 'complete';
  return t.taken === 0 ? 'missed' : 'partial';
}

export function slotKey(scheduleId: string, at: Date): string {
  return `${scheduleId}@${at.toISOString()}`;
}

/** Status of each occurrence, matching logs by schedule and instant. */
export function resolveSlots<T extends LoggedSlot>(
  occurrences: Occurrence[],
  logs: T[],
  now: Date,
  graceMinutes: number,
): Array<{ occurrence: Occurrence; status: SlotStatus; log: T | null }> {
  const byKey = new Map(logs.map((log) => [slotKey(log.scheduleId, log.scheduledFor), log]));
  return occurrences.map((occurrence) => {
    const log = byKey.get(slotKey(occurrence.scheduleId, occurrence.at)) ?? null;
    return { occurrence, log, status: slotStatus({ at: occurrence.at, log, now, graceMinutes }) };
  });
}

/**
 * Streaks count consecutive complete days ending today. Days with nothing due neither extend nor
 * break a streak, and today only breaks it once a dose is actually missed or skipped.
 */
export function streaks(days: DayAdherence[]): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  for (const day of days) {
    if (day.status === 'complete') {
      run += 1;
      longest = Math.max(longest, run);
    } else if (day.status === 'partial' || day.status === 'missed') {
      run = 0;
    }
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const day = days[i]!;
    if (day.status === 'complete') current += 1;
    else if (day.status === 'partial' || day.status === 'missed') break;
  }
  return { current, longest };
}

/** Adherence for every date from `from` to `to`, using the user's zone and grace window. */
export function computeAdherence(args: {
  rules: ScheduleRule[];
  logs: LoggedSlot[];
  from: IsoDate;
  to: IsoDate;
  now: Date;
  zone: string;
  graceMinutes: number;
}): AdherenceReport {
  const dates = dateRange(args.from, args.to);
  const occurrences = occurrencesForDates(args.rules, dates, args.zone);
  const slots = resolveSlots(occurrences, args.logs, args.now, args.graceMinutes);

  const totals = emptyTally();
  const byDay = new Map(dates.map((d) => [d, emptyTally()]));
  const byMedication: Record<string, Tally> = {};
  for (const { occurrence, status } of slots) {
    add(totals, status);
    add(byDay.get(occurrence.date)!, status);
    add((byMedication[occurrence.medicationId] ??= emptyTally()), status);
  }
  const days = dates.map((date) => {
    const tally = finish(byDay.get(date)!);
    return { date, ...tally, status: dayStatus(tally) };
  });
  Object.values(byMedication).forEach(finish);
  const { current, longest } = streaks(days);
  return {
    from: args.from,
    to: args.to,
    totals: finish(totals),
    days,
    byMedication,
    currentStreak: current,
    longestStreak: longest,
  };
}

/** The first date of a window of `days` days ending on `to`. */
export function windowStart(to: IsoDate, days: number): IsoDate {
  return addDays(to, -(days - 1));
}
