import { Module } from '@nestjs/common';
import { ForecastService } from './forecast.service.js';
import { RefillsController } from './refills.controller.js';
import { RefillsService } from './refills.service.js';

@Module({
  controllers: [RefillsController],
  providers: [RefillsService, ForecastService],
  exports: [ForecastService],
})
export class RefillsModule {}
