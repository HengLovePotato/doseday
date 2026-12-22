import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import { CreateScheduleDto, ScheduleDto, UpdateScheduleDto } from './schedules.dto.js';
import { SchedulesService } from './schedules.service.js';

export class EndScheduleResultDto {
  /** True when the schedule had not started yet and was removed instead of ended. */
  deleted: boolean;
  schedule: ScheduleDto | null;
}

@ApiTags('schedules')
@ApiCookieAuth()
@Controller()
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  /** Add a schedule to a medication. */
  @Post('medications/:medicationId/schedules')
  create(
    @CurrentUser() user: AuthUser,
    @Param('medicationId', UuidParam) medicationId: string,
    @Body() dto: CreateScheduleDto,
  ): Promise<ScheduleDto> {
    return this.schedules.create(user, medicationId, dto);
  }

  /** Edit a schedule. Once doses are logged, only the dose amount, end date, limits and instructions can change. */
  @Patch('schedules/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: UpdateScheduleDto,
  ): Promise<ScheduleDto> {
    return this.schedules.update(user, id, dto);
  }

  /** End this schedule today and start a new timing tomorrow (keeps past doses intact). */
  @Post('schedules/:id/replace')
  replace(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
    @Body() dto: CreateScheduleDto,
  ): Promise<ScheduleDto> {
    return this.schedules.replace(user, id, dto);
  }

  /** Stop a schedule after today. */
  @HttpCode(200)
  @Post('schedules/:id/end')
  end(
    @CurrentUser() user: AuthUser,
    @Param('id', UuidParam) id: string,
  ): Promise<EndScheduleResultDto> {
    return this.schedules.end(user, id);
  }

  /** Delete a schedule that has no logged doses. */
  @HttpCode(204)
  @Delete('schedules/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.schedules.remove(user, id);
  }
}
