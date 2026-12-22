import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import type { DayStatus } from '../domain/adherence.js';

export class AdherenceQuery {
  /** Window length in days: 7, 30 or 90 (default 30). */
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 30, 90])
  days?: 7 | 30 | 90;
}

export class TallyDto {
  /** Settled doses: taken + skipped + missed. */
  due: number;
  taken: number;
  /** Taken within the grace window. */
  onTime: number;
  skipped: number;
  missed: number;
  /** Still inside their window with nothing logged (not in `due`). */
  pending: number;
  /** taken / due (0–1), or null when nothing was due. */
  rate: number | null;
}

export class DayAdherenceDto extends TallyDto {
  date: string;
  /** none · pending · complete · partial · missed */
  status: DayStatus;
}

export class MedicationAdherenceRowDto extends TallyDto {
  medicationId: string;
  name: string;
  colour: string;
}

export class AdherenceDto {
  from: string;
  to: string;
  days: number;
  totals: TallyDto;
  daily: DayAdherenceDto[];
  medications: MedicationAdherenceRowDto[];
  /** Consecutive complete days ending today (looks back up to 180 days). */
  currentStreak: number;
  /** Longest run of complete days in the last 180 days. */
  longestStreak: number;
}
