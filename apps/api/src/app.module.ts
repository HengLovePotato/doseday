import { type DynamicModule, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import type { AppConfig } from './config/config.js';
import { APP_CONFIG } from './config/tokens.js';
import { DosesModule } from './doses/doses.module.js';
import { HealthController } from './health/health.controller.js';
import { InsightsModule } from './insights/insights.module.js';
import { MedicationsModule } from './medications/medications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RefillsModule } from './refills/refills.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';

@Module({})
export class AppModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        // Only the auth endpoints opt in to this limiter (see AuthController).
        ThrottlerModule.forRoot([{ name: 'auth', ttl: 60_000, limit: config.authRateLimit }]),
        PrismaModule,
        AuthModule,
        MedicationsModule,
        SchedulesModule,
        DosesModule,
        RefillsModule,
        InsightsModule,
      ],
      controllers: [HealthController],
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}
