import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/current-user.js';
import { UuidParam } from '../common/uuid.pipe.js';
import { CreateRefillDto, ForecastRowDto, RefillDto, RefillResultDto } from './refills.dto.js';
import { RefillsService } from './refills.service.js';

@ApiTags('refills')
@ApiCookieAuth()
@Controller()
export class RefillsController {
  constructor(private readonly refills: RefillsService) {}

  /** When each active medication runs out and when to reorder, most urgent first. */
  @Get('refills/forecast')
  forecast(@CurrentUser() user: AuthUser): Promise<ForecastRowDto[]> {
    return this.refills.forecastAll(user);
  }

  /** Refill history for a medication, newest first. */
  @Get('medications/:medicationId/refills')
  list(
    @CurrentUser() user: AuthUser,
    @Param('medicationId', UuidParam) medicationId: string,
  ): Promise<RefillDto[]> {
    return this.refills.list(user, medicationId);
  }

  /** Record a refill; its quantity is added to stock. */
  @Post('medications/:medicationId/refills')
  create(
    @CurrentUser() user: AuthUser,
    @Param('medicationId', UuidParam) medicationId: string,
    @Body() dto: CreateRefillDto,
  ): Promise<RefillResultDto> {
    return this.refills.create(user, medicationId, dto);
  }

  /** Remove a mistaken refill; its quantity is taken back out of stock. */
  @HttpCode(204)
  @Delete('refills/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', UuidParam) id: string): Promise<void> {
    return this.refills.remove(user, id);
  }
}
