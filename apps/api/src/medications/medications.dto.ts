import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { RefillDto, RefillForecastDto } from '../refills/refills.dto.js';
import { CreateScheduleDto, ScheduleDto } from '../schedules/schedules.dto.js';

export const MEDICATION_FORMS = [
  'TABLET',
  'CAPSULE',
  'LIQUID',
  'INJECTION',
  'INHALER',
  'DROPS',
  'CREAM',
  'PATCH',
  'POWDER',
  'OTHER',
] as const;
export type MedicationFormValue = (typeof MEDICATION_FORMS)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateMedicationDto {
  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'The name must be 1–80 characters.' })
  name: string;

  /** e.g. "500 mg" or "10 mg/5 ml". */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  strength?: string | null;

  @IsOptional()
  @IsIn(MEDICATION_FORMS)
  form?: MedicationFormValue;

  /** What one counted unit is called (tablet, ml, puff…). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 20)
  unit?: string;

  /** Units on hand now. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  stockQuantity?: number;

  /** Days before running out to reorder (0–90). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  refillLeadDays?: number;

  /** Chip colour as #rrggbb. */
  @IsOptional()
  @Transform(lower)
  @Matches(/^#[0-9a-f]{6}$/, { message: 'Colours are #rrggbb hex values.' })
  colour?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  /** Optional first schedule, created in the same transaction. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateScheduleDto)
  schedule?: CreateScheduleDto;
}

export class UpdateMedicationDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'The name must be 1–80 characters.' })
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  strength?: string | null;

  @IsOptional()
  @IsIn(MEDICATION_FORMS)
  form?: MedicationFormValue;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 20)
  unit?: string;

  /** Corrects the stock count after counting what is actually left. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  stockQuantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  refillLeadDays?: number;

  @IsOptional()
  @Transform(lower)
  @Matches(/^#[0-9a-f]{6}$/, { message: 'Colours are #rrggbb hex values.' })
  colour?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class ListMedicationsQuery {
  /** Include archived medications. */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeArchived?: boolean;
}

export class MedicationDto {
  id: string;
  name: string;
  strength: string | null;
  form: MedicationFormValue;
  unit: string;
  stockQuantity: number;
  refillLeadDays: number;
  colour: string;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  schedules: ScheduleDto[];
  forecast: RefillForecastDto | null;
}

export class MedicationAdherenceDto {
  /** Settled doses due in the last 30 days. */
  due: number;
  taken: number;
  onTime: number;
  skipped: number;
  missed: number;
  rate: number | null;
}

export class MedicationDetailDto extends MedicationDto {
  refills: RefillDto[];
  adherence30: MedicationAdherenceDto;
}
