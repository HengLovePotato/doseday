import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../common/current-user.js';
import { toRule } from '../common/mappers.js';
import { computeAdherence, windowStart } from '../domain/adherence.js';
import { addDays, todayIn, zonedInstant } from '../domain/dates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdherenceDto } from './insights.dto.js';

/** Streaks look back this far. */
export const STREAK_LOOKBACK_DAYS = 180;

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async adherence(
    user: AuthUser,
    days: 7 | 30 | 90,
    now: Date = new Date(),
  ): Promise<AdherenceDto> {
    const to = todayIn(user.timezone, now);
    const from = windowStart(to, days);
    const lookbackFrom = windowStart(to, Math.max(days, STREAK_LOOKBACK_DAYS));

    const medications = await this.prisma.medication.findMany({
      where: { userId: user.id, archivedAt: null },
      include: { schedules: true },
      orderBy: { name: 'asc' },
    });
    const logs = await this.prisma.doseLog.findMany({
      where: {
        userId: user.id,
        medicationId: { in: medications.map((m) => m.id) },
        scheduledFor: {
          gte: zonedInstant(lookbackFrom, '00:00', user.timezone),
          lt: zonedInstant(addDays(to, 1), '00:00', user.timezone),
        },
      },
      select: { scheduleId: true, scheduledFor: true, status: true, takenAt: true },
    });
    const rules = medications.flatMap((m) => m.schedules.map(toRule));
    const slots = logs.map((l) => ({
      ...l,
      scheduleId: l.scheduleId!,
      scheduledFor: l.scheduledFor!,
    }));
    const common = {
      rules,
      logs: slots,
      to,
      now,
      zone: user.timezone,
      graceMinutes: user.graceMinutes,
    };

    const report = computeAdherence({ ...common, from });
    const longRun =
      days >= STREAK_LOOKBACK_DAYS ? report : computeAdherence({ ...common, from: lookbackFrom });

    return {
      from,
      to,
      days,
      totals: report.totals,
      daily: report.days,
      medications: medications
        .filter((m) => report.byMedication[m.id])
        .map((m) => ({
          medicationId: m.id,
          name: m.name,
          colour: m.colour,
          ...report.byMedication[m.id]!,
        })),
      currentStreak: longRun.currentStreak,
      longestStreak: longRun.longestStreak,
    };
  }
}
