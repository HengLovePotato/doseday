import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { SlotStatus } from '../domain/dose-status.js';
import { RefillForecastDto } from '../refills/refills.dto.js';

export class SlotActionDto {
  @IsUUID()
  scheduleId: string;

  /** The slot's instant exactly as returned by GET /today (ISO 8601). */
  @IsDateString({ strict: true })
  scheduledFor: string;

  /** take · skip · undo */
  @IsIn(['take', 'skip', 'undo'])
  action: 'take' | 'skip' | 'undo';

  /** When it was actually taken (defaults to now). Only for take. */
  @IsOptional()
  @IsDateString({ strict: true })
  takenAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class AsNeededDoseDto {
  /** The medication's AS_NEEDED schedule. */
  @IsUUID()
  scheduleId: string;

  /** Defaults to now; can be back-dated up to 30 days. */
  @IsOptional()
  @IsDateString({ strict: true })
  takenAt?: string;

  /** Defaults to the schedule's dose amount. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999)
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class TodayQuery {
  /** Day to show (YYYY-MM-DD in your time zone); defaults to today. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Dates must be YYYY-MM-DD.' })
  date?: string;
}

export class HistoryQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Dates must be YYYY-MM-DD.' })
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Dates must be YYYY-MM-DD.' })
  to?: string;

  @IsOptional()
  @IsUUID()
  medicationId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class DoseLogDto {
  id: string;
  medicationId: string;
  medicationName: string;
  colour: string;
  unit: string;
  scheduleId: string | null;
  /** Null for as-needed doses. */
  scheduledFor: string | null;
  status: 'TAKEN' | 'SKIPPED';
  takenAt: string | null;
  amount: number;
  note: string | null;
  /** True for as-needed doses. */
  asNeeded: boolean;
}

export class SlotLogDto {
  id: string;
  status: 'TAKEN' | 'SKIPPED';
  takenAt: string | null;
  note: string | null;
}

export class SlotDto {
  scheduleId: string;
  medicationId: string;
  medicationName: string;
  strength: string | null;
  colour: string;
  unit: string;
  amount: number;
  /** Local wall-clock time "HH:MM". */
  time: string;
  scheduledFor: string;
  /** upcoming · due · taken · taken_late · skipped · missed */
  status: SlotStatus;
  instructions: string | null;
  log: SlotLogDto | null;
  /** Whether this slot can be taken, skipped or undone now. */
  canLog: boolean;
}

export class AsNeededDto {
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
  /** As-needed doses taken on the selected day. */
  todaysDoses: DoseLogDto[];
}

export class TodaySummaryDto {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  due: number;
  upcoming: number;
}

export class RefillAlertDto {
  medicationId: string;
  medicationName: string;
  forecast: RefillForecastDto;
}

export class TodayDto {
  date: string;
  /** The user's "today", for comparing with `date`. */
  today: string;
  timezone: string;
  summary: TodaySummaryDto;
  slots: SlotDto[];
  asNeeded: AsNeededDto[];
  refillAlerts: RefillAlertDto[];
}
