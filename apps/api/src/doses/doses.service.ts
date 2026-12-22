import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError, notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { num, toRule } from '../common/mappers.js';
import { resolveSlots } from '../domain/adherence.js';
import { assertAsNeededAllowed, checkAsNeeded, checkAsNeededInsert } from '../domain/as-needed.js';
import { addDays, isIsoDate, localDateOf, todayIn, zonedInstant } from '../domain/dates.js';
import { assertLoggable, slotStatus, transition } from '../domain/dose-status.js';
import { DomainError } from '../domain/errors.js';
import { fromHundredths, toHundredths } from '../domain/money.js';
import {
  type Occurrence,
  findOccurrence,
  isActiveOn,
  occurrencesForDates,
} from '../domain/schedule.js';
import type { DoseLog, Medication, Schedule } from '../generated/prisma/client.js';
import { type Db, PrismaService } from '../prisma/prisma.service.js';
import { ForecastService } from '../refills/forecast.service.js';
import type {
  AsNeededDoseDto,
  AsNeededDto,
  DoseLogDto,
  HistoryQuery,
  SlotActionDto,
  SlotDto,
  TodayDto,
} from './doses.dto.js';

const HOUR = 3_600_000;
const ALERT_STATUSES = new Set(['out', 'refill_now', 'soon']);

function toLogDto(log: DoseLog, medication: Medication): DoseLogDto {
  return {
    id: log.id,
    medicationId: log.medicationId,
    medicationName: medication.name,
    colour: medication.colour,
    unit: medication.unit,
    scheduleId: log.scheduleId,
    scheduledFor: log.scheduledFor?.toISOString() ?? null,
    status: log.status,
    takenAt: log.takenAt?.toISOString() ?? null,
    amount: num(log.amount),
    note: log.note,
    asNeeded: log.scheduledFor === null,
  };
}

function isLoggable(date: string, zone: string, now: Date): boolean {
  try {
    assertLoggable(date, zone, now);
    return true;
  } catch {
    return false;
  }
}

function parseInstant(value: string | undefined, now: Date, field: string): Date {
  if (value === undefined) return now;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    throw new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'VALIDATION_FAILED',
      `${field} is not a valid time.`,
    );
  }
  if (instant.getTime() > now.getTime() + 60_000) {
    throw new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'VALIDATION_FAILED',
      `${field} cannot be in the future.`,
    );
  }
  return instant;
}

@Injectable()
export class DosesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly forecasts: ForecastService,
  ) {}

  /** Serialises stock changes and as-needed checks for one medication. */
  private async lockMedication(db: Db, medicationId: string): Promise<Medication> {
    await db.$queryRaw`SELECT id FROM medications WHERE id = ${medicationId}::uuid FOR UPDATE`;
    return db.medication.findUniqueOrThrow({ where: { id: medicationId } });
  }

  private async ownedSchedule(user: AuthUser, scheduleId: string, db: Db) {
    const schedule = await db.schedule.findFirst({
      where: { id: scheduleId, medication: { userId: user.id } },
      include: { medication: true },
    });
    if (!schedule) throw notFound('Schedule');
    if (schedule.medication.archivedAt) {
      throw new DomainError(
        'MEDICATION_ARCHIVED',
        'This medication is archived. Restore it to log doses.',
      );
    }
    return schedule;
  }

  private slotDto(
    occurrence: Occurrence,
    schedule: Schedule,
    medication: Medication,
    log: DoseLog | null,
    user: AuthUser,
    now: Date,
  ): SlotDto {
    return {
      scheduleId: occurrence.scheduleId,
      medicationId: medication.id,
      medicationName: medication.name,
      strength: medication.strength,
      colour: medication.colour,
      unit: medication.unit,
      amount: occurrence.amount,
      time: occurrence.time,
      scheduledFor: occurrence.at.toISOString(),
      status: slotStatus({ at: occurrence.at, log, now, graceMinutes: user.graceMinutes }),
      instructions: schedule.instructions,
      log: log
        ? {
            id: log.id,
            status: log.status,
            takenAt: log.takenAt?.toISOString() ?? null,
            note: log.note,
          }
        : null,
      canLog: isLoggable(occurrence.date, user.timezone, now),
    };
  }

  async today(user: AuthUser, requested?: string, now: Date = new Date()): Promise<TodayDto> {
    const today = todayIn(user.timezone, now);
    const date = requested ?? today;
    if (!isIsoDate(date)) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'date is not a real date.',
      );
    }
    const medications = await this.prisma.medication.findMany({
      where: { userId: user.id, archivedAt: null },
      include: { schedules: true },
      orderBy: { name: 'asc' },
    });
    const medById = new Map(medications.map((m) => [m.id, m]));
    const scheduleById = new Map(
      medications.flatMap((m) => m.schedules.map((s) => [s.id, s] as const)),
    );
    const rules = medications.flatMap((m) => m.schedules.map(toRule));

    const dayStart = zonedInstant(date, '00:00', user.timezone);
    const dayEnd = zonedInstant(addDays(date, 1), '00:00', user.timezone);
    const ids = medications.map((m) => m.id);
    const slotLogs = await this.prisma.doseLog.findMany({
      where: {
        userId: user.id,
        medicationId: { in: ids },
        scheduledFor: { gte: dayStart, lt: dayEnd },
      },
    });
    const occurrences = occurrencesForDates(
      rules.filter((r) => r.kind !== 'AS_NEEDED'),
      [date],
      user.timezone,
    );
    const resolved = resolveSlots(
      occurrences,
      slotLogs.map((l) => ({ ...l, scheduleId: l.scheduleId!, scheduledFor: l.scheduledFor! })),
      now,
      user.graceMinutes,
    );
    const slots = resolved.map(({ occurrence, log }) =>
      this.slotDto(
        occurrence,
        scheduleById.get(occurrence.scheduleId)!,
        medById.get(occurrence.medicationId)!,
        log,
        user,
        now,
      ),
    );

    // As-needed medications: limits are checked against "now" when viewing today.
    const prnRules = rules.filter((r) => r.kind === 'AS_NEEDED' && isActiveOn(r, date));
    const prnMedIds = [...new Set(prnRules.map((r) => r.medicationId))];
    const reference = date === today ? now : dayEnd;
    const prnLogs = await this.prisma.doseLog.findMany({
      where: {
        userId: user.id,
        medicationId: { in: prnMedIds },
        scheduledFor: null,
        status: 'TAKEN',
        takenAt: {
          gte: new Date(Math.min(dayStart.getTime(), reference.getTime() - 48 * HOUR)),
          lt: dayEnd,
        },
      },
      orderBy: { takenAt: 'asc' },
    });
    const asNeeded: AsNeededDto[] = prnRules.map((rule) => {
      const medication = medById.get(rule.medicationId)!;
      const schedule = scheduleById.get(rule.id)!;
      const medLogs = prnLogs.filter((l) => l.medicationId === rule.medicationId);
      const check = checkAsNeeded({
        maxPerDay: rule.maxPerDay!,
        minHoursBetween: rule.minHoursBetween ?? 0,
        takenTimes: medLogs.map((l) => l.takenAt!),
        at: reference,
      });
      const last = medLogs.filter((l) => l.takenAt! <= reference).at(-1);
      return {
        scheduleId: rule.id,
        medicationId: medication.id,
        medicationName: medication.name,
        strength: medication.strength,
        colour: medication.colour,
        unit: medication.unit,
        amount: rule.doseAmount,
        maxPerDay: rule.maxPerDay!,
        minHoursBetween: rule.minHoursBetween ?? 0,
        instructions: schedule.instructions,
        takenInLast24h: check.takenInLast24h,
        lastTakenAt: last?.takenAt?.toISOString() ?? null,
        allowedNow: date === today && check.allowed,
        nextAllowedAt: check.nextAllowedAt?.toISOString() ?? null,
        todaysDoses: medLogs
          .filter((l) => l.takenAt! >= dayStart && l.takenAt! < dayEnd)
          .map((l) => toLogDto(l, medication)),
      };
    });

    const forecasts = await this.forecasts.forecast(user, medications, now);
    const refillAlerts = medications
      .map((m) => ({ medicationId: m.id, medicationName: m.name, forecast: forecasts.get(m.id)! }))
      .filter((a) => ALERT_STATUSES.has(a.forecast.status));

    const count = (...statuses: SlotDto['status'][]) =>
      slots.filter((s) => statuses.includes(s.status)).length;
    return {
      date,
      today,
      timezone: user.timezone,
      summary: {
        total: slots.length,
        taken: count('taken', 'taken_late'),
        skipped: count('skipped'),
        missed: count('missed'),
        due: count('due'),
        upcoming: count('upcoming'),
      },
      slots,
      asNeeded,
      refillAlerts,
    };
  }

  /** Take, skip or undo one scheduled dose. Stock moves in the same transaction. */
  async slotAction(user: AuthUser, dto: SlotActionDto, now: Date = new Date()): Promise<SlotDto> {
    return this.prisma.$transaction(async (tx) => {
      const schedule = await this.ownedSchedule(user, dto.scheduleId, tx);
      if (schedule.kind === 'AS_NEEDED') {
        throw new DomainError(
          'NOT_A_SLOT',
          'As-needed doses have no fixed slots. Log them with /doses/as-needed.',
        );
      }
      const at = new Date(dto.scheduledFor);
      const localDate = localDateOf(at, user.timezone);
      const occurrence = findOccurrence(toRule(schedule), at, user.timezone, [
        addDays(localDate, -1),
        localDate,
        addDays(localDate, 1),
      ]);
      if (!occurrence) {
        throw new DomainError('NOT_A_SLOT', 'This schedule has no dose at that time.');
      }
      assertLoggable(occurrence.date, user.timezone, now);

      const medication = await this.lockMedication(tx, schedule.medicationId);
      const existing = await tx.doseLog.findUnique({
        where: {
          scheduleId_scheduledFor: { scheduleId: schedule.id, scheduledFor: occurrence.at },
        },
      });
      const next = transition(existing?.status ?? null, dto.action);
      const note = dto.note?.trim() || null;
      let log: DoseLog | null;
      let stock = medication.stockQuantity;

      if (next === null) {
        // undo
        if (existing!.status === 'TAKEN' && toHundredths(existing!.stockDeducted) > 0) {
          stock = (
            await tx.medication.update({
              where: { id: medication.id },
              data: { stockQuantity: { increment: existing!.stockDeducted } },
            })
          ).stockQuantity;
        }
        await tx.doseLog.delete({ where: { id: existing!.id } });
        log = null;
      } else if (next === 'TAKEN') {
        const takenAt = parseInstant(dto.takenAt, now, 'takenAt');
        const amount = toHundredths(occurrence.amount);
        const deducted = Math.min(amount, Math.max(0, toHundredths(stock)));
        const data = {
          status: 'TAKEN' as const,
          takenAt,
          amount: fromHundredths(amount),
          stockDeducted: fromHundredths(deducted),
          note: note ?? existing?.note ?? null,
        };
        log = existing
          ? await tx.doseLog.update({ where: { id: existing.id }, data })
          : await tx.doseLog.create({
              data: {
                ...data,
                userId: user.id,
                medicationId: medication.id,
                scheduleId: schedule.id,
                scheduledFor: occurrence.at,
              },
            });
        if (deducted > 0) {
          await tx.medication.update({
            where: { id: medication.id },
            data: { stockQuantity: { decrement: fromHundredths(deducted) } },
          });
        }
      } else {
        log = await tx.doseLog.create({
          data: {
            userId: user.id,
            medicationId: medication.id,
            scheduleId: schedule.id,
            scheduledFor: occurrence.at,
            status: 'SKIPPED',
            takenAt: null,
            amount: occurrence.amount,
            stockDeducted: 0,
            note,
          },
        });
      }
      return this.slotDto(occurrence, schedule, medication, log, user, now);
    });
  }

  /** Log an as-needed dose within its 24-hour maximum and minimum gap. */
  async logAsNeeded(
    user: AuthUser,
    dto: AsNeededDoseDto,
    now: Date = new Date(),
  ): Promise<DoseLogDto> {
    return this.prisma.$transaction(async (tx) => {
      const schedule = await this.ownedSchedule(user, dto.scheduleId, tx);
      if (schedule.kind !== 'AS_NEEDED') {
        throw new DomainError(
          'NOT_AS_NEEDED',
          'This schedule has fixed times. Take its doses from Today instead.',
        );
      }
      const takenAt = parseInstant(dto.takenAt, now, 'takenAt');
      const localDate = localDateOf(takenAt, user.timezone);
      assertLoggable(localDate, user.timezone, now);
      const rule = toRule(schedule);
      if (!isActiveOn(rule, localDate)) {
        throw new DomainError('NOT_A_SLOT', 'This as-needed schedule is not active on that day.');
      }

      const medication = await this.lockMedication(tx, schedule.medicationId);
      const recent = await tx.doseLog.findMany({
        where: {
          medicationId: medication.id,
          scheduledFor: null,
          status: 'TAKEN',
          takenAt: {
            gte: new Date(takenAt.getTime() - 48 * HOUR),
            lte: new Date(takenAt.getTime() + 48 * HOUR),
          },
        },
        select: { takenAt: true },
      });
      assertAsNeededAllowed(
        checkAsNeededInsert({
          maxPerDay: rule.maxPerDay!,
          minHoursBetween: rule.minHoursBetween ?? 0,
          existing: recent.map((r) => r.takenAt!),
          at: takenAt,
        }),
      );

      const amount = toHundredths(dto.amount ?? rule.doseAmount);
      const deducted = Math.min(amount, Math.max(0, toHundredths(medication.stockQuantity)));
      const log = await tx.doseLog.create({
        data: {
          userId: user.id,
          medicationId: medication.id,
          scheduleId: schedule.id,
          scheduledFor: null,
          status: 'TAKEN',
          takenAt,
          amount: fromHundredths(amount),
          stockDeducted: fromHundredths(deducted),
          note: dto.note?.trim() || null,
        },
      });
      if (deducted > 0) {
        await tx.medication.update({
          where: { id: medication.id },
          data: { stockQuantity: { decrement: fromHundredths(deducted) } },
        });
      }
      return toLogDto(log, medication);
    });
  }

  /** Deletes any dose log (scheduled or as-needed) and returns its stock. */
  async remove(user: AuthUser, id: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const log = await tx.doseLog.findFirst({ where: { id, userId: user.id } });
      if (!log) throw notFound('Dose');
      assertLoggable(
        localDateOf(log.scheduledFor ?? log.takenAt!, user.timezone),
        user.timezone,
        now,
      );
      await this.lockMedication(tx, log.medicationId);
      if (toHundredths(log.stockDeducted) > 0) {
        await tx.medication.update({
          where: { id: log.medicationId },
          data: { stockQuantity: { increment: log.stockDeducted } },
        });
      }
      await tx.doseLog.delete({ where: { id } });
    });
  }

  /** Logged doses (scheduled and as-needed) between two dates, newest first. */
  async history(user: AuthUser, q: HistoryQuery): Promise<DoseLogDto[]> {
    const today = todayIn(user.timezone);
    const to = q.to ?? today;
    const from = q.from ?? addDays(to, -29);
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Use a real date range with from ≤ to.',
      );
    }
    const start = zonedInstant(from, '00:00', user.timezone);
    const end = zonedInstant(addDays(to, 1), '00:00', user.timezone);
    const logs = await this.prisma.doseLog.findMany({
      where: {
        userId: user.id,
        ...(q.medicationId ? { medicationId: q.medicationId } : {}),
        OR: [
          { scheduledFor: { gte: start, lt: end } },
          { scheduledFor: null, takenAt: { gte: start, lt: end } },
        ],
      },
      include: { medication: true },
    });
    const when = (l: DoseLog) => (l.scheduledFor ?? l.takenAt!).getTime();
    return logs
      .sort((a, b) => when(b) - when(a))
      .slice(0, q.limit ?? 200)
      .map((l) => toLogDto(l, l.medication));
  }
}
