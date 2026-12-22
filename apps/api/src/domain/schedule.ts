import { DomainError } from './errors.js';
import { type IsoDate, daysBetween, isoWeekday, zonedInstant } from './dates.js';

export type ScheduleKind = 'DAILY' | 'WEEKLY' | 'INTERVAL' | 'AS_NEEDED';

/** The parts of a schedule the rules need, with dates as ISO strings and amounts as numbers. */
export interface ScheduleRule {
  id: string;
  medicationId: string;
  kind: ScheduleKind;
  times: string[];
  daysOfWeek: number[];
  intervalDays: number | null;
  doseAmount: number;
  startDate: IsoDate;
  endDate: IsoDate | null;
  maxPerDay: number | null;
  minHoursBetween: number | null;
}

/** One expected dose: a schedule, a local date and time, and the UTC instant they mean. */
export interface Occurrence {
  scheduleId: string;
  medicationId: string;
  date: IsoDate;
  time: string;
  at: Date;
  amount: number;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isActiveOn(rule: ScheduleRule, date: IsoDate): boolean {
  return date >= rule.startDate && (rule.endDate === null || date <= rule.endDate);
}

/** Whether a timed schedule has doses on this date. AS_NEEDED never has fixed doses. */
export function occursOn(rule: ScheduleRule, date: IsoDate): boolean {
  if (!isActiveOn(rule, date)) return false;
  switch (rule.kind) {
    case 'DAILY':
      return true;
    case 'WEEKLY':
      return rule.daysOfWeek.includes(isoWeekday(date));
    case 'INTERVAL':
      return daysBetween(rule.startDate, date) % (rule.intervalDays ?? 1) === 0;
    case 'AS_NEEDED':
      return false;
  }
}

export function occurrencesOn(rule: ScheduleRule, date: IsoDate, zone: string): Occurrence[] {
  if (!occursOn(rule, date)) return [];
  return rule.times.map((time) => ({
    scheduleId: rule.id,
    medicationId: rule.medicationId,
    date,
    time,
    at: zonedInstant(date, time, zone),
    amount: rule.doseAmount,
  }));
}

/** All expected doses for the given schedules on the given dates, in time order. */
export function occurrencesForDates(
  rules: ScheduleRule[],
  dates: IsoDate[],
  zone: string,
): Occurrence[] {
  const out: Occurrence[] = [];
  for (const date of dates) {
    for (const rule of rules) out.push(...occurrencesOn(rule, date, zone));
  }
  return out.sort(
    (a, b) => a.at.getTime() - b.at.getTime() || a.medicationId.localeCompare(b.medicationId),
  );
}

/** Finds the occurrence a client refers to by its instant, or null if the schedule has no dose then. */
export function findOccurrence(
  rule: ScheduleRule,
  at: Date,
  zone: string,
  candidates: IsoDate[],
): Occurrence | null {
  for (const date of candidates) {
    const match = occurrencesOn(rule, date, zone).find((o) => o.at.getTime() === at.getTime());
    if (match) return match;
  }
  return null;
}

/** Units this schedule uses on a date (0 for AS_NEEDED). */
export function plannedUnitsOn(rule: ScheduleRule, date: IsoDate): number {
  return occursOn(rule, date) ? rule.times.length * rule.doseAmount : 0;
}

export interface ScheduleInput {
  kind: ScheduleKind;
  times?: string[];
  daysOfWeek?: number[];
  intervalDays?: number | null;
  startDate: IsoDate;
  endDate?: IsoDate | null;
  maxPerDay?: number | null;
  minHoursBetween?: number | null;
}

export interface NormalisedSchedule {
  times: string[];
  daysOfWeek: number[];
  intervalDays: number | null;
  maxPerDay: number | null;
  minHoursBetween: number | null;
}

/**
 * Checks that a schedule carries exactly the fields its kind needs and returns them tidied: times
 * de-duplicated and sorted, weekdays sorted, fields of other kinds cleared. Mirrors the
 * `schedules_kind_fields` CHECK constraint so callers get a readable 422 instead of a DB error.
 */
export function normaliseSchedule(input: ScheduleInput): NormalisedSchedule {
  const fail = (message: string): never => {
    throw new DomainError('INVALID_SCHEDULE', message);
  };
  if (input.endDate && input.endDate < input.startDate)
    fail('The end date is before the start date.');

  if (input.kind === 'AS_NEEDED') {
    const maxPerDay = input.maxPerDay ?? null;
    const minHoursBetween = input.minHoursBetween ?? 0;
    if (maxPerDay === null || !Number.isInteger(maxPerDay) || maxPerDay < 1 || maxPerDay > 24) {
      fail('As-needed schedules need a maximum of 1–24 doses per 24 hours.');
    }
    if (minHoursBetween < 0 || minHoursBetween > 72) {
      fail('The minimum gap between as-needed doses must be 0–72 hours.');
    }
    return { times: [], daysOfWeek: [], intervalDays: null, maxPerDay, minHoursBetween };
  }

  const times = [...new Set(input.times ?? [])].sort();
  if (times.length === 0) fail('Add at least one dose time.');
  if (times.length > 12) fail('A schedule can have at most 12 dose times a day.');
  const badTime = times.find((t) => !TIME.test(t));
  if (badTime) fail(`"${badTime}" is not a 24-hour HH:MM time.`);

  let daysOfWeek: number[] = [];
  let intervalDays: number | null = null;
  if (input.kind === 'WEEKLY') {
    daysOfWeek = [...new Set(input.daysOfWeek ?? [])].sort((a, b) => a - b);
    if (daysOfWeek.length === 0) fail('Pick at least one day of the week.');
    if (daysOfWeek.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
      fail('Days of the week are numbered 1 (Monday) to 7 (Sunday).');
    }
  }
  if (input.kind === 'INTERVAL') {
    intervalDays = input.intervalDays ?? null;
    if (
      intervalDays === null ||
      !Number.isInteger(intervalDays) ||
      intervalDays < 2 ||
      intervalDays > 365
    ) {
      fail('Interval schedules repeat every 2–365 days (use Daily for every day).');
    }
  }
  return { times, daysOfWeek, intervalDays, maxPerDay: null, minHoursBetween: null };
}
