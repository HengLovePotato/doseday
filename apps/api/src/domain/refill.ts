import { type IsoDate, addDays, daysBetween } from './dates.js';
import { fromHundredths, toHundredths } from './money.js';
import { type ScheduleRule, plannedUnitsOn } from './schedule.js';

export type RefillStatus = 'no_schedule' | 'out' | 'refill_now' | 'soon' | 'ok';

export interface RefillForecast {
  stock: number;
  /** Average planned units per day over the next 28 days (timed doses + as-needed average). */
  dailyUse: number;
  /** Whole days the stock covers, counting today's remaining doses; null if beyond the horizon. */
  daysLeft: number | null;
  /** First date the stock cannot cover the planned doses; null if beyond the horizon. */
  runsOutOn: IsoDate | null;
  /** runsOutOn minus the refill lead time (never earlier than today). */
  refillBy: IsoDate | null;
  status: RefillStatus;
}

/** "Soon" means the refill-by date falls within this many days. */
export const SOON_DAYS = 7;
export const HORIZON_DAYS = 365;

/**
 * Simulates stock day by day: today uses only the doses not yet logged, later days use every
 * planned dose plus the recent as-needed average. The first day whose doses the stock cannot cover
 * is the run-out date. Works with schedule end dates, weekly and interval patterns.
 */
export function forecastRefill(args: {
  stock: number;
  refillLeadDays: number;
  rules: ScheduleRule[];
  today: IsoDate;
  /** Units still planned for today (timed doses not yet taken, skipped or missed). */
  remainingToday: number;
  /** Average as-needed units per day, e.g. over the last 14 days. */
  asNeededPerDay: number;
}): RefillForecast {
  const stock = toHundredths(args.stock);
  const prn = toHundredths(args.asNeededPerDay);
  const timed = args.rules.filter((r) => r.kind !== 'AS_NEEDED');

  const needOn = (offset: number): number => {
    if (offset === 0) return toHundredths(args.remainingToday) + prn;
    const date = addDays(args.today, offset);
    return timed.reduce((sum, rule) => sum + toHundredths(plannedUnitsOn(rule, date)), 0) + prn;
  };

  let next28 = 0;
  for (let i = 1; i <= 28; i += 1) next28 += needOn(i);
  const dailyUse = Math.round(next28 / 28) / 100;

  let cumulative = 0;
  let runsOutOn: IsoDate | null = null;
  let anyNeed = false;
  for (let offset = 0; offset <= HORIZON_DAYS; offset += 1) {
    const need = needOn(offset);
    if (need > 0) anyNeed = true;
    cumulative += need;
    if (cumulative > stock) {
      runsOutOn = addDays(args.today, offset);
      break;
    }
  }

  if (!anyNeed) {
    return {
      stock: fromHundredths(stock),
      dailyUse: 0,
      daysLeft: null,
      runsOutOn: null,
      refillBy: null,
      status: 'no_schedule',
    };
  }
  if (runsOutOn === null) {
    return {
      stock: fromHundredths(stock),
      dailyUse,
      daysLeft: null,
      runsOutOn: null,
      refillBy: null,
      status: 'ok',
    };
  }
  const daysLeft = daysBetween(args.today, runsOutOn);
  let refillBy = addDays(runsOutOn, -args.refillLeadDays);
  if (refillBy < args.today) refillBy = args.today;

  let status: RefillStatus;
  if (stock <= 0 || daysLeft === 0) status = 'out';
  else if (refillBy <= args.today) status = 'refill_now';
  else if (daysBetween(args.today, refillBy) <= SOON_DAYS) status = 'soon';
  else status = 'ok';

  return { stock: fromHundredths(stock), dailyUse, daysLeft, runsOutOn, refillBy, status };
}
