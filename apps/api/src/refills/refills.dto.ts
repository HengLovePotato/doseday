import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import type { RefillStatus } from '../domain/refill.js';

export class CreateRefillDto {
  /** Units added to stock. */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000)
  quantity: number;

  /** Date of the refill (YYYY-MM-DD); defaults to today. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Dates must be YYYY-MM-DD.' })
  refilledOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class RefillDto {
  id: string;
  medicationId: string;
  quantity: number;
  refilledOn: string;
  note: string | null;
  createdAt: string;
}

export class RefillForecastDto {
  stock: number;
  /** Average planned units per day over the next 28 days. */
  dailyUse: number;
  daysLeft: number | null;
  runsOutOn: string | null;
  refillBy: string | null;
  /** no_schedule · out · refill_now · soon · ok */
  status: RefillStatus;
}

export class ForecastRowDto {
  medicationId: string;
  name: string;
  strength: string | null;
  unit: string;
  colour: string;
  refillLeadDays: number;
  forecast: RefillForecastDto;
}

export class RefillResultDto {
  refill: RefillDto;
  /** Stock after the refill. */
  stockQuantity: number;
}
