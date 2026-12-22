import type { Schedule, ScheduleInput, ScheduleKind } from '../api/types';

/** Form state for a schedule; numbers stay strings until submit. */
export interface ScheduleDraft {
  kind: ScheduleKind;
  times: string[];
  daysOfWeek: number[];
  intervalDays: string;
  doseAmount: string;
  startDate: string;
  endDate: string;
  maxPerDay: string;
  minHoursBetween: string;
  instructions: string;
}

export function emptyDraft(startDate = ''): ScheduleDraft {
  return {
    kind: 'DAILY',
    times: ['08:00'],
    daysOfWeek: [1],
    intervalDays: '2',
    doseAmount: '1',
    startDate,
    endDate: '',
    maxPerDay: '4',
    minHoursBetween: '4',
    instructions: '',
  };
}

export function draftFrom(s: Schedule): ScheduleDraft {
  return {
    kind: s.kind,
    times: s.times.length ? s.times : ['08:00'],
    daysOfWeek: s.daysOfWeek.length ? s.daysOfWeek : [1],
    intervalDays: String(s.intervalDays ?? 2),
    doseAmount: String(s.doseAmount),
    startDate: s.startDate,
    endDate: s.endDate ?? '',
    maxPerDay: String(s.maxPerDay ?? 4),
    minHoursBetween: String(s.minHoursBetween ?? 4),
    instructions: s.instructions ?? '',
  };
}

export type DraftErrors = Partial<Record<keyof ScheduleDraft, string>>;

/** Client-side checks mirroring the API rules; returns the payload or the errors to show. */
export function draftToInput(d: ScheduleDraft): { input?: ScheduleInput; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const dose = Number(d.doseAmount);
  if (!d.doseAmount || !Number.isFinite(dose) || dose <= 0)
    errors.doseAmount = 'Enter the amount per dose.';
  if (d.endDate && d.startDate && d.endDate < d.startDate)
    errors.endDate = 'The end date is before the start.';

  const base = {
    kind: d.kind,
    doseAmount: dose,
    ...(d.startDate ? { startDate: d.startDate } : {}),
    endDate: d.endDate || null,
    instructions: d.instructions.trim() || null,
  };

  if (d.kind === 'AS_NEEDED') {
    const max = Number(d.maxPerDay);
    const gap = d.minHoursBetween === '' ? 0 : Number(d.minHoursBetween);
    if (!Number.isInteger(max) || max < 1 || max > 24) errors.maxPerDay = 'Between 1 and 24 doses.';
    if (!Number.isFinite(gap) || gap < 0 || gap > 72)
      errors.minHoursBetween = 'Between 0 and 72 hours.';
    if (Object.keys(errors).length) return { errors };
    return { input: { ...base, maxPerDay: max, minHoursBetween: gap }, errors };
  }

  const times = [...new Set(d.times.filter(Boolean))].sort();
  if (times.length === 0) errors.times = 'Add at least one time.';
  const input: ScheduleInput = { ...base, times };
  if (d.kind === 'WEEKLY') {
    if (d.daysOfWeek.length === 0) errors.daysOfWeek = 'Pick at least one day.';
    input.daysOfWeek = [...d.daysOfWeek].sort((a, b) => a - b);
  }
  if (d.kind === 'INTERVAL') {
    const every = Number(d.intervalDays);
    if (!Number.isInteger(every) || every < 2 || every > 365)
      errors.intervalDays = 'Every 2 to 365 days.';
    input.intervalDays = every;
  }
  if (Object.keys(errors).length) return { errors };
  return { input, errors };
}
