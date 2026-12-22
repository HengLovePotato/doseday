import { Injectable } from '@nestjs/common';
import { notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { num, toRule } from '../common/mappers.js';
import { type LoggedSlot, computeAdherence, windowStart } from '../domain/adherence.js';
import { dateFromDb, todayIn, zonedInstant, addDays } from '../domain/dates.js';
import type { RefillForecast } from '../domain/refill.js';
import { type MedicationWithSchedules, ForecastService } from '../refills/forecast.service.js';
import { toRefillDto } from '../refills/refills.service.js';
import { scheduleData, toScheduleDto } from '../schedules/schedules.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateMedicationDto,
  MedicationDetailDto,
  MedicationDto,
  UpdateMedicationDto,
} from './medications.dto.js';

@Injectable()
export class MedicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly forecasts: ForecastService,
  ) {}

  private async toDto(
    user: AuthUser,
    m: MedicationWithSchedules,
    forecast: RefillForecast | null,
  ): Promise<MedicationDto> {
    const today = todayIn(user.timezone);
    const withHistory = new Set(
      (
        await this.prisma.doseLog.groupBy({
          by: ['scheduleId'],
          where: { scheduleId: { in: m.schedules.map((s) => s.id) } },
        })
      ).map((row) => row.scheduleId),
    );
    return {
      id: m.id,
      name: m.name,
      strength: m.strength,
      form: m.form,
      unit: m.unit,
      stockQuantity: num(m.stockQuantity),
      refillLeadDays: m.refillLeadDays,
      colour: m.colour,
      notes: m.notes,
      archivedAt: m.archivedAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
      schedules: [...m.schedules]
        .sort((a, b) => dateFromDb(b.startDate).localeCompare(dateFromDb(a.startDate)))
        .map((s) => toScheduleDto(s, withHistory.has(s.id), today)),
      forecast,
    };
  }

  async list(user: AuthUser, includeArchived = false): Promise<MedicationDto[]> {
    const medications = await this.prisma.medication.findMany({
      where: { userId: user.id, ...(includeArchived ? {} : { archivedAt: null }) },
      include: { schedules: true },
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
    });
    const forecasts = await this.forecasts.forecast(
      user,
      medications.filter((m) => !m.archivedAt),
    );
    return Promise.all(medications.map((m) => this.toDto(user, m, forecasts.get(m.id) ?? null)));
  }

  private async owned(user: AuthUser, id: string) {
    const medication = await this.prisma.medication.findFirst({
      where: { id, userId: user.id },
      include: { schedules: true },
    });
    if (!medication) throw notFound('Medication');
    return medication;
  }

  async get(user: AuthUser, id: string): Promise<MedicationDetailDto> {
    const medication = await this.owned(user, id);
    const forecast = medication.archivedAt
      ? null
      : ((await this.forecasts.forecast(user, [medication])).get(id) ?? null);

    const today = todayIn(user.timezone);
    const from = windowStart(today, 30);
    const logs = await this.prisma.doseLog.findMany({
      where: {
        medicationId: id,
        scheduledFor: {
          gte: zonedInstant(from, '00:00', user.timezone),
          lt: zonedInstant(addDays(today, 1), '00:00', user.timezone),
        },
      },
    });
    const report = computeAdherence({
      rules: medication.schedules.map(toRule),
      logs: logs.map((l): LoggedSlot => ({
        scheduleId: l.scheduleId!,
        scheduledFor: l.scheduledFor!,
        status: l.status,
        takenAt: l.takenAt,
      })),
      from,
      to: today,
      now: new Date(),
      zone: user.timezone,
      graceMinutes: user.graceMinutes,
    });
    const refills = await this.prisma.refill.findMany({
      where: { medicationId: id },
      orderBy: [{ refilledOn: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    });
    const { pending: _pending, ...adherence30 } = report.totals;
    return {
      ...(await this.toDto(user, medication, forecast)),
      refills: refills.map(toRefillDto),
      adherence30,
    };
  }

  async create(user: AuthUser, dto: CreateMedicationDto): Promise<MedicationDetailDto> {
    const { schedule, ...fields } = dto;
    const today = todayIn(user.timezone);
    const scheduleRow = schedule ? scheduleData(schedule, today) : null;
    const created = await this.prisma.$transaction(async (tx) => {
      const medication = await tx.medication.create({
        data: {
          ...fields,
          notes: fields.notes?.trim() || null,
          strength: fields.strength || null,
          userId: user.id,
        },
      });
      if (scheduleRow)
        await tx.schedule.create({ data: { ...scheduleRow, medicationId: medication.id } });
      return medication;
    });
    return this.get(user, created.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateMedicationDto): Promise<MedicationDetailDto> {
    await this.owned(user, id);
    await this.prisma.medication.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.strength !== undefined ? { strength: dto.strength || null } : {}),
      },
    });
    return this.get(user, id);
  }

  /** Archived medications drop off Today and the forecast but keep their history. */
  async setArchived(user: AuthUser, id: string, archived: boolean): Promise<MedicationDetailDto> {
    const medication = await this.owned(user, id);
    if (Boolean(medication.archivedAt) !== archived) {
      await this.prisma.medication.update({
        where: { id },
        data: { archivedAt: archived ? new Date() : null },
      });
    }
    return this.get(user, id);
  }

  /** Permanently deletes a medication with its schedules, dose history and refills. */
  async remove(user: AuthUser, id: string): Promise<void> {
    await this.owned(user, id);
    await this.prisma.medication.delete({ where: { id } });
  }
}
