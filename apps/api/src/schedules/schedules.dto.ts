import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { ScheduleKind } from '../domain/schedule.js';

export const SCHEDULE_KINDS = ['DAILY', 'WEEKLY', 'INTERVAL', 'AS_NEEDED'] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateScheduleDto {
  /** DAILY, WEEKLY (on daysOfWeek), INTERVAL (every intervalDays) or AS_NEEDED. */
  @IsIn(SCHEDULE_KINDS)
  kind: ScheduleKind;

  /** Local "HH:MM" times (not used for AS_NEEDED). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @Matches(HHMM, { each: true, message: 'Times must be 24-hour HH:MM.' })
  times?: string[];

  /** ISO weekdays 1 (Mon) – 7 (Sun), for WEEKLY. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  daysOfWeek?: number[];

  /** Repeat every N days (2–365), for INTERVAL. */
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(365)
  intervalDays?: number | null;

  /** Units per dose, e.g. 1 tablet or 2.5 ml. */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999)
  doseAmount: number;

  /** First day (YYYY-MM-DD); defaults to today in your time zone. */
  @IsOptional()
  @Matches(ISO_DATE, { message: 'Dates must be YYYY-MM-DD.' })
  startDate?: string;

  /** Inclusive last day (YYYY-MM-DD) for a fixed course; omit for ongoing. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(ISO_DATE, { message: 'Dates must be YYYY-MM-DD.' })
  endDate?: string | null;

  /** AS_NEEDED: most doses in any 24 hours (1–24). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  maxPerDay?: number | null;

  /** AS_NEEDED: minimum hours between doses (0–72). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(72)
  minHoursBetween?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  instructions?: string | null;
}

/** Fields that can change on a schedule; times, kind and dates need `replace` once doses are logged. */
export class UpdateScheduleDto {
  @IsOptional()
  @IsIn(SCHEDULE_KINDS)
  kind?: ScheduleKind;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @Matches(HHMM, { each: true, message: 'Times must be 24-hour HH:MM.' })
  times?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  daysOfWeek?: number[];

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(365)
  intervalDays?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999)
  doseAmount?: number;

  @IsOptional()
  @Matches(ISO_DATE, { message: 'Dates must be YYYY-MM-DD.' })
  startDate?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(ISO_DATE, { message: 'Dates must be YYYY-MM-DD.' })
  endDate?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  maxPerDay?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(72)
  minHoursBetween?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  instructions?: string | null;
}

export class ScheduleDto {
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
  /** True once any dose has been logged against it; its timing can then only change via replace. */
  hasHistory: boolean;
  /** True when today falls between the start and end dates. */
  activeToday: boolean;
}
