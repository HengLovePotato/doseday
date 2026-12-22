import { DateTime, IANAZone } from 'luxon';

/** A calendar date as "YYYY-MM-DD" (no time, no zone). */
export type IsoDate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimezone(zone: string): boolean {
  return IANAZone.isValidZone(zone);
}

export function isIsoDate(value: string): value is IsoDate {
  return ISO_DATE.test(value) && DateTime.fromISO(value, { zone: 'utc' }).isValid;
}

/** Today's date in the given time zone. */
export function todayIn(zone: string, now: Date = new Date()): IsoDate {
  return DateTime.fromJSDate(now, { zone }).toISODate()!;
}

/** The local calendar date of an instant in the given zone. */
export function localDateOf(instant: Date, zone: string): IsoDate {
  return DateTime.fromJSDate(instant, { zone }).toISODate()!;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return DateTime.fromISO(date, { zone: 'utc' }).plus({ days }).toISODate()!;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round(
    DateTime.fromISO(to, { zone: 'utc' }).diff(DateTime.fromISO(from, { zone: 'utc' }), 'days')
      .days,
  );
}

/** ISO weekday 1 (Monday) – 7 (Sunday). */
export function isoWeekday(date: IsoDate): number {
  return DateTime.fromISO(date, { zone: 'utc' }).weekday;
}

/** Inclusive list of dates from `from` to `to`. */
export function dateRange(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * The UTC instant of a local wall-clock time on a date in a zone. Times that do not exist because
 * of a daylight-saving jump are moved forward by the size of the gap (Luxon's behaviour).
 */
export function zonedInstant(date: IsoDate, time: string, zone: string): Date {
  return DateTime.fromISO(`${date}T${time}`, { zone }).toJSDate();
}

/** Converts a Postgres DATE (read by Prisma as UTC midnight) to an ISO date string. */
export function dateFromDb(value: Date): IsoDate {
  return value.toISOString().slice(0, 10);
}

/** Converts an ISO date string to the Date value Prisma writes to a DATE column. */
export function dateToDb(value: IsoDate): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
