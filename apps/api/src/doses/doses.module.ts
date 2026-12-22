import { Module } from '@nestjs/common';
import { RefillsModule } from '../refills/refills.module.js';
import { DosesController } from './doses.controller.js';
import { DosesService } from './doses.service.js';

@Module({ imports: [RefillsModule], controllers: [DosesController], providers: [DosesService] })
export class DosesModule {}
