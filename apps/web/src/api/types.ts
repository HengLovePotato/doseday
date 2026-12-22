// Shapes returned by the Doseday API (see docs/openapi.yaml).

export interface User {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  graceMinutes: number;
  createdAt: string;
}

export type ScheduleKind = 'DAILY' | 'WEEKLY' | 'INTERVAL' | 'AS_NEEDED';
export type MedicationForm =
  | 'TABLET'
  | 'CAPSULE'
  | 'LIQUID'
  | 'INJECTION'
  | 'INHALER'
  | 'DROPS'
  | 'CREAM'
  | 'PATCH'
  | 'POWDER'
  | 'OTHER';

export interface Schedule {
  id: string;
  medicationId: string;
  kind: ScheduleKind;
  times: string[];
  daysOfWeek: number[];
  intervalDays: number | null;
  doseAmount: number;
  startDate: string;
  endDate: string | null;
  maxPerDay: number | null;
  minHoursBetween: number | null;
  instructions: string | null;
  hasHistory: boolean;
  activeToday: boolean;
}

export interface ScheduleInput {
  kind: ScheduleKind;
  times?: string[];
  daysOfWeek?: number[];
  intervalDays?: number | null;
  doseAmount: number;
  startDate?: string;
  endDate?: string | null;
  maxPerDay?: number | null;
  minHoursBetween?: number | null;
  instructions?: string | null;
}

export type RefillStatus = 'no_schedule' | 'out' | 'refill_now' | 'soon' | 'ok';

export interface RefillForecast {
  stock: number;
  dailyUse: number;
  daysLeft: number | null;
  runsOutOn: string | null;
  refillBy: string | null;
  status: RefillStatus;
}

export interface Refill {
  id: string;
  medicationId: string;
  quantity: number;
  refilledOn: string;
  note: string | null;
  createdAt: string;
}

export interface Medication {
  id: string;
  name: string;
  strength: string | null;
  form: MedicationForm;
  unit: string;
  stockQuantity: number;
  refillLeadDays: number;
  colour: string;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  schedules: Schedule[];
  forecast: RefillForecast | null;
}

export interface Tally {
  due: number;
  taken: number;
  onTime: number;
  skipped: number;
  missed: number;
  rate: number | null;
}

export interface MedicationDetail extends Medication {
  refills: Refill[];
  adherence30: Tally;
}

export interface MedicationInput {
  name: string;
  strength?: string | null;
  form?: MedicationForm;
  unit?: string;
  stockQuantity?: number;
  refillLeadDays?: number;
  colour?: string;
  notes?: string | null;
  schedule?: ScheduleInput;
}

export type SlotStatus = 'upcoming' | 'due' | 'taken' | 'taken_late' | 'skipped' | 'missed';

export interface Slot {
  scheduleId: string;
  medicationId: string;
  medicationName: string;
  strength: string | null;
  colour: string;
  unit: string;
  amount: number;
  time: string;
  scheduledFor: string;
  status: SlotStatus;
  instructions: string | null;
  log: {
    id: string;
    status: 'TAKEN' | 'SKIPPED';
    takenAt: string | null;
    note: string | null;
  } | null;
  canLog: boolean;
}

export interface DoseLog {
  id: string;
  medicationId: string;
  medicationName: string;
  colour: string;
  unit: string;
  scheduleId: string | null;
  scheduledFor: string | null;
  status: 'TAKEN' | 'SKIPPED';
  takenAt: string | null;
  amount: number;
  note: string | null;
  asNeeded: boolean;
}

export interface AsNeeded {
  scheduleId: string;
  medicationId: string;
  medicationName: string;
  strength: string | null;
  colour: string;
  unit: string;
  amount: number;
  maxPerDay: number;
  minHoursBetween: number;
  instructions: string | null;
  takenInLast24h: number;
  lastTakenAt: string | null;
  allowedNow: boolean;
  nextAllowedAt: string | null;
  todaysDoses: DoseLog[];
}

export interface TodayView {
  date: string;
  today: string;
  timezone: string;
  summary: {
    total: number;
    taken: number;
    skipped: number;
    missed: number;
    due: number;
    upcoming: number;
  };
  slots: Slot[];
  asNeeded: AsNeeded[];
  refillAlerts: Array<{ medicationId: string; medicationName: string; forecast: RefillForecast }>;
}

export type DayStatus = 'none' | 'pending' | 'complete' | 'partial' | 'missed';

export interface Adherence {
  from: string;
  to: string;
  days: number;
  totals: Tally & { pending: number };
  daily: Array<Tally & { pending: number; date: string; status: DayStatus }>;
  medications: Array<
    Tally & { pending: number; medicationId: string; name: string; colour: string }
  >;
  currentStreak: number;
  longestStreak: number;
}

export interface ForecastRow {
  medicationId: string;
  name: string;
  strength: string | null;
  unit: string;
  colour: string;
  refillLeadDays: number;
  forecast: RefillForecast;
}
