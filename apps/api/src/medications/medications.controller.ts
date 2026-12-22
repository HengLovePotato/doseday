import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import {
  CreateMedicationDto,
  ListMedicationsQuery,
  MedicationDetailDto,
  MedicationDto,
  UpdateMedicationDto,
} from './medications.dto.js';
import { MedicationsService } from './medications.service.js';

@ApiTags('medications')
@ApiCookieAuth()
@Controller('medications')
export class MedicationsController {
  constructor(private readonly medications: MedicationsService) {}

  /** Your medications with their schedules and refill forecast. */
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListMedicationsQuery,
  ): Promise<MedicationDto[]> {
    return this.medications.list(user, query.includeArchived ?? false);
  }

  /** Add a medication, optionally with its first schedule. */
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMedicationDto,
  ): Promise<MedicationDetailDto> {
    return this.medications.create(user, dto);
  }

  /** One medication with schedules, forecast, recent refills and 30-day adherence. */
  @Get(':id')
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<MedicationDetailDto> {
    return this.medications.get(user, id);
  }

  /** Edit details or correct the stock count. */
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: UpdateMedicationDto,
  ): Promise<MedicationDetailDto> {
    return this.medications.update(user, id, dto);
  }

  /** Hide from Today and the forecast, keeping history. */
  @HttpCode(200)
  @Post(':id/archive')
  archive(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<MedicationDetailDto> {
    return this.medications.setArchived(user, id, true);
  }

  /** Bring an archived medication back. */
  @HttpCode(200)
  @Post(':id/restore')
  restore(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<MedicationDetailDto> {
    return this.medications.setArchived(user, id, false);
  }

  /** Delete permanently, including dose history and refills. */
  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.medications.remove(user, id);
  }
}
