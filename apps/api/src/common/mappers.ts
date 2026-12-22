import { dateFromDb } from '../domain/dates.js';
import type { ScheduleRule } from '../domain/schedule.js';
import type { Schedule } from '../generated/prisma/client.js';

/** Prisma Decimal (or null) → number (or null). Quantities have two decimals at most. */
export function num(value: { toString(): string }): number;
export function num(value: { toString(): string } | null): number | null;
export function num(value: { toString(): string } | null): number | null {
  return value === null ? null : Number(value.toString());
}

export function toRule(schedule: Schedule): ScheduleRule {
  return {
    id: schedule.id,
    medicationId: schedule.medicationId,
    kind: schedule.kind,
    times: schedule.times,
    daysOfWeek: schedule.daysOfWeek,
    intervalDays: schedule.intervalDays,
    doseAmount: num(schedule.doseAmount),
    startDate: dateFromDb(schedule.startDate),
    endDate: schedule.endDate ? dateFromDb(schedule.endDate) : null,
    maxPerDay: schedule.maxPerDay,
    minHoursBetween: num(schedule.minHoursBetween),
  };
}
