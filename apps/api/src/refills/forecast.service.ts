import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../common/current-user.js';
import { num, toRule } from '../common/mappers.js';
import { slotKey } from '../domain/adherence.js';
import { addDays, todayIn, zonedInstant } from '../domain/dates.js';
import { slotStatus } from '../domain/dose-status.js';
import { type RefillForecast, forecastRefill } from '../domain/refill.js';
import { occurrencesOn } from '../domain/schedule.js';
import type { Medication, Schedule } from '../generated/prisma/client.js';
import { type Db, PrismaService } from '../prisma/prisma.service.js';

export type MedicationWithSchedules = Medication & { schedules: Schedule[] };

/** As-needed use is averaged over this many days for the forecast. */
export const AS_NEEDED_AVERAGE_DAYS = 14;

/** Gathers what the refill forecast needs from the database and runs it per medication. */
@Injectable()
export class ForecastService {
  constructor(private readonly prisma: PrismaService) {}

  async forecast(
    user: AuthUser,
    medications: MedicationWithSchedules[],
    now: Date = new Date(),
    db: Db = this.prisma,
  ): Promise<Map<string, RefillForecast>> {
    const result = new Map<string, RefillForecast>();
    if (medications.length === 0) return result;
    const today = todayIn(user.timezone, now);
    const ids = medications.map((m) => m.id);

    const dayStart = zonedInstant(today, '00:00', user.timezone);
    const dayEnd = zonedInstant(addDays(today, 1), '00:00', user.timezone);
    const todaysLogs = await db.doseLog.findMany({
      where: { medicationId: { in: ids }, scheduledFor: { gte: dayStart, lt: dayEnd } },
      select: { scheduleId: true, scheduledFor: true },
    });
    const logged = new Set(todaysLogs.map((l) => slotKey(l.scheduleId!, l.scheduledFor!)));

    const since = new Date(now.getTime() - AS_NEEDED_AVERAGE_DAYS * 86_400_000);
    const prnUse = await db.doseLog.groupBy({
      by: ['medicationId'],
      where: {
        medicationId: { in: ids },
        scheduledFor: null,
        status: 'TAKEN',
        takenAt: { gte: since },
      },
      _sum: { amount: true },
    });
    const prnByMed = new Map(prnUse.map((row) => [row.medicationId, num(row._sum.amount) ?? 0]));

    for (const medication of medications) {
      const rules = medication.schedules.map(toRule);
      let remainingToday = 0;
      for (const rule of rules) {
        for (const occ of occurrencesOn(rule, today, user.timezone)) {
          if (logged.has(slotKey(occ.scheduleId, occ.at))) continue;
          const status = slotStatus({
            at: occ.at,
            log: null,
            now,
            graceMinutes: user.graceMinutes,
          });
          if (status !== 'missed') remainingToday += occ.amount;
        }
      }
      result.set(
        medication.id,
        forecastRefill({
          stock: num(medication.stockQuantity),
          refillLeadDays: medication.refillLeadDays,
          rules,
          today,
          remainingToday,
          asNeededPerDay: (prnByMed.get(medication.id) ?? 0) / AS_NEEDED_AVERAGE_DAYS,
        }),
      );
    }
    return result;
  }
}
