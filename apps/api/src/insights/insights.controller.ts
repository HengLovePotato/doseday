import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { AdherenceDto, AdherenceQuery } from './insights.dto.js';
import { InsightsService } from './insights.service.js';

@ApiTags('insights')
@ApiCookieAuth()
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  /** Adherence per day and per medication over 7, 30 or 90 days, with streaks. */
  @Get('adherence')
  adherence(@CurrentUser() user: AuthUser, @Query() query: AdherenceQuery): Promise<AdherenceDto> {
    return this.insights.adherence(user, query.days ?? 30);
  }
}
