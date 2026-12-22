import { Module } from '@nestjs/common';
import { RefillsModule } from '../refills/refills.module.js';
import { MedicationsController } from './medications.controller.js';
import { MedicationsService } from './medications.service.js';

@Module({
  imports: [RefillsModule],
  controllers: [MedicationsController],
  providers: [MedicationsService],
})
export class MedicationsModule {}
