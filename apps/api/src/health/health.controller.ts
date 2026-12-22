import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/current-user.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class HealthDto {
  status: 'ok';
  database: 'ok';
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness and database check, used by Docker health checks. */
  @Public()
  @Get()
  async check(): Promise<HealthDto> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'ok' };
  }
}
