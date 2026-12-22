import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import {
  AsNeededDoseDto,
  DoseLogDto,
  HistoryQuery,
  SlotActionDto,
  SlotDto,
  TodayDto,
  TodayQuery,
} from './doses.dto.js';
import { DosesService } from './doses.service.js';

@ApiTags('doses')
@ApiCookieAuth()
@Controller()
export class DosesController {
  constructor(private readonly doses: DosesService) {}

  /** The day's dose timeline, as-needed medications with their limits, and refill alerts. */
  @Get('today')
  today(@CurrentUser() user: AuthUser, @Query() query: TodayQuery): Promise<TodayDto> {
    return this.doses.today(user, query.date);
  }

  /** Take, skip or undo a scheduled dose. */
  @HttpCode(200)
  @Post('doses/slot')
  slot(@CurrentUser() user: AuthUser, @Body() dto: SlotActionDto): Promise<SlotDto> {
    return this.doses.slotAction(user, dto);
  }

  /** Log an as-needed dose; refused with 409 when it breaks the 24-hour maximum or minimum gap. */
  @Post('doses/as-needed')
  asNeeded(@CurrentUser() user: AuthUser, @Body() dto: AsNeededDoseDto): Promise<DoseLogDto> {
    return this.doses.logAsNeeded(user, dto);
  }

  /** Dose history between two dates (default: the last 30 days), newest first. */
  @Get('doses')
  history(@CurrentUser() user: AuthUser, @Query() query: HistoryQuery): Promise<DoseLogDto[]> {
    return this.doses.history(user, query);
  }

  /** Delete a logged dose and return its stock. */
  @HttpCode(204)
  @Delete('doses/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.doses.remove(user, id);
  }
}
