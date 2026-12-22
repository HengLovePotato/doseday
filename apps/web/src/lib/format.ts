import type { MedicationForm, RefillForecast, Schedule, ScheduleInput } from '../api/types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NAMES = WEEKDAYS;

const NO_PLURAL = new Set(['ml', 'mg', 'g', 'mcg', 'iu', 'units']);

/** "1 tablet", "2 tablets", "2.5 ml". */
export function quantity(amount: number, unit: string): string {
  const n = Number.isInteger(amount) ? String(amount) : String(Math.round(amount * 100) / 100);
  const plural = amount !== 1 && !NO_PLURAL.has(unit.toLowerCase()) && !unit.endsWith('s');
  return `${n} ${unit}${plural ? 's' : ''}`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

const timesPhrase = (times: string[] = []) => {
  const count = times.length;
  const freq = count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`;
  return { freq, at: `at ${list(times)}` };
};

/** Human summary of a schedule, e.g. "Twice daily at 08:00 and 20:00". */
export function describeSchedule(
  s:
    | Pick<
        Schedule,
        'kind' | 'times' | 'daysOfWeek' | 'intervalDays' | 'maxPerDay' | 'minHoursBetween'
      >
    | ScheduleInput,
): string {
  const { freq, at } = timesPhrase(s.times);
  switch (s.kind) {
    case 'DAILY':
      return `${freq[0]!.toUpperCase()}${freq.slice(1)} daily ${at}`;
    case 'WEEKLY': {
      const days = [...(s.daysOfWeek ?? [])].sort((a, b) => a - b);
      const label =
        days.length === 7
          ? 'Every day'
          : days.join(',') === '1,2,3,4,5'
            ? 'Weekdays'
            : days.join(',') === '6,7'
              ? 'Weekends'
              : list(days.map((d) => WEEKDAYS[d - 1]!));
      return `${label} ${at}`;
    }
    case 'INTERVAL':
      return `Every ${s.intervalDays ?? '?'} days ${at}`;
    case 'AS_NEEDED': {
      const gap = s.minHoursBetween ? ` · ${s.minHoursBetween} h apart` : '';
      return `As needed · max ${s.maxPerDay ?? '?'} in 24 h${gap}`;
    }
  }
}

export const FORM_LABELS: Record<MedicationForm, string> = {
  TABLET: 'Tablet',
  CAPSULE: 'Capsule',
  LIQUID: 'Liquid',
  INJECTION: 'Injection',
  INHALER: 'Inhaler',
  DROPS: 'Drops',
  CREAM: 'Cream',
  PATCH: 'Patch',
  POWDER: 'Powder',
  OTHER: 'Other',
};

export const DEFAULT_UNIT: Record<MedicationForm, string> = {
  TABLET: 'tablet',
  CAPSULE: 'capsule',
  LIQUID: 'ml',
  INJECTION: 'dose',
  INHALER: 'puff',
  DROPS: 'drop',
  CREAM: 'application',
  PATCH: 'patch',
  POWDER: 'sachet',
  OTHER: 'dose',
};

/** "Wed 23 Dec" for an ISO date. */
export function formatDate(
  iso: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(y!, m! - 1, d!)),
  );
}

/** "14:05" for an instant, in the given zone. */
export function formatClock(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(instant));
}

/** "Today 14:05", "Tomorrow 02:00" or "Fri 25 Dec 09:00" relative to `today` in the zone. */
export function formatWhen(instant: string, timeZone: string, today: string): string {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(instant));
  const clock = formatClock(instant, timeZone);
  if (date === today) return `today ${clock}`;
  if (date === addDays(today, 1)) return `tomorrow ${clock}`;
  if (date === addDays(today, -1)) return `yesterday ${clock}`;
  return `${formatDate(date)} ${clock}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export type PartOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export function partOfDay(time: string): PartOfDay {
  const hour = Number(time.slice(0, 2));
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Evening';
  return 'Night';
}

export function percent(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

/** One-line refill summary: "Refill by Sat 26 Dec · runs out Sat 2 Jan". */
export function refillSummary(f: RefillForecast | null): string {
  if (!f) return 'Archived';
  switch (f.status) {
    case 'no_schedule':
      return 'No planned doses';
    case 'out':
      return f.stock <= 0 ? 'Out of stock' : `Runs out today`;
    case 'refill_now':
      return `Refill now · runs out ${formatDate(f.runsOutOn!)}`;
    case 'soon':
    case 'ok':
      return f.runsOutOn
        ? `Refill by ${formatDate(f.refillBy!)} · lasts ${f.daysLeft} days`
        : 'More than a year of stock';
  }
}

export function timezones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  const zones = supported ? supported('timeZone') : ['UTC'];
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Today's ISO date in a time zone (the browser's when none is given). */
export function todayIn(timeZone?: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Chip colours offered for medications. */
export const COLOURS = [
  '#0f766e',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#b91c1c',
  '#d97706',
  '#65a30d',
  '#0891b2',
  '#475569',
];
