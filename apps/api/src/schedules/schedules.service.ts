import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError, notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { num } from '../common/mappers.js';
import { addDays, dateFromDb, dateToDb, isIsoDate, localDateOf, todayIn } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { type ScheduleInput, normaliseSchedule } from '../domain/schedule.js';
import type { Prisma, Schedule } from '../generated/prisma/client.js';
import { type Db, PrismaService } from '../prisma/prisma.service.js';
import type { CreateScheduleDto, ScheduleDto, UpdateScheduleDto } from './schedules.dto.js';

export function toScheduleDto(s: Schedule, hasHistory: boolean, today: string): ScheduleDto {
  const startDate = dateFromDb(s.startDate);
  const endDate = s.endDate ? dateFromDb(s.endDate) : null;
  return {
    id: s.id,
    medicationId: s.medicationId,
    kind: s.kind,
    times: s.times,
    daysOfWeek: s.daysOfWeek,
    intervalDays: s.intervalDays,
    doseAmount: num(s.doseAmount),
    startDate,
    endDate,
    maxPerDay: s.maxPerDay,
    minHoursBetween: num(s.minHoursBetween),
    instructions: s.instructions,
    hasHistory,
    activeToday: startDate <= today && (endDate === null || endDate >= today),
  };
}

function badDate(field: string): never {
  throw new ApiError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'VALIDATION_FAILED',
    `${field} is not a real date.`,
    {
      fields: [{ field, messages: ['Use a real calendar date (YYYY-MM-DD).'] }],
    },
  );
}

/** Validates a schedule (kind rules, real dates) and returns the columns to write. */
export function scheduleData(dto: CreateScheduleDto, defaultStart: string) {
  const startDate = dto.startDate ?? defaultStart;
  if (!isIsoDate(startDate)) badDate('startDate');
  if (dto.endDate && !isIsoDate(dto.endDate)) badDate('endDate');
  const input: ScheduleInput = { ...dto, startDate };
  const normalised = normaliseSchedule(input);
  return {
    kind: dto.kind,
    ...normalised,
    doseAmount: dto.doseAmount,
    startDate: dateToDb(startDate),
    endDate: dto.endDate ? dateToDb(dto.endDate) : null,
    instructions: dto.instructions?.trim() || null,
  };
}

const STRUCTURAL: Array<keyof UpdateScheduleDto> = [
  'kind',
  'times',
  'daysOfWeek',
  'intervalDays',
  'startDate',
];

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Loads a schedule the user owns, or 404. */
  async owned(user: AuthUser, id: string, db: Db = this.prisma) {
    const schedule = await db.schedule.findFirst({
      where: { id, medication: { userId: user.id } },
      include: { medication: true },
    });
    if (!schedule) throw notFound('Schedule');
    return schedule;
  }

  /** The local date of the latest dose logged against a schedule, or null. */
  private async lastLoggedDate(user: AuthUser, scheduleId: string, db: Db): Promise<string | null> {
    const last = await db.doseLog.findFirst({
      where: { scheduleId },
      orderBy: [{ scheduledFor: { sort: 'desc', nulls: 'last' } }, { takenAt: 'desc' }],
      select: { scheduledFor: true, takenAt: true },
    });
    const instant = last?.scheduledFor ?? last?.takenAt;
    return instant ? localDateOf(instant, user.timezone) : null;
  }

  async create(user: AuthUser, medicationId: string, dto: CreateScheduleDto): Promise<ScheduleDto> {
    const medication = await this.prisma.medication.findFirst({
      where: { id: medicationId, userId: user.id },
    });
    if (!medication) throw notFound('Medication');
    if (medication.archivedAt) {
      throw new DomainError(
        'MEDICATION_ARCHIVED',
        'Restore this medication before adding schedules.',
      );
    }
    const today = todayIn(user.timezone);
    const created = await this.prisma.schedule.create({
      data: { medicationId, ...scheduleData(dto, today) },
    });
    return toScheduleDto(created, false, today);
  }

  async update(user: AuthUser, id: string, dto: UpdateScheduleDto): Promise<ScheduleDto> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.owned(user, id, tx);
      const today = todayIn(user.timezone);
      const lastLogged = await this.lastLoggedDate(user, id, tx);
      const hasHistory = lastLogged !== null;

      const currentDto: CreateScheduleDto = {
        kind: current.kind,
        times: current.times,
        daysOfWeek: current.daysOfWeek,
        intervalDays: current.intervalDays,
        doseAmount: num(current.doseAmount),
        startDate: dateFromDb(current.startDate),
        endDate: current.endDate ? dateFromDb(current.endDate) : null,
        maxPerDay: current.maxPerDay,
        minHoursBetween: num(current.minHoursBetween),
        instructions: current.instructions,
      };
      // DTO instances carry every declared field, unset ones as undefined: drop those before merging.
      const changes = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
      const merged: CreateScheduleDto = { ...currentDto, ...changes };

      if (hasHistory) {
        const changed = STRUCTURAL.filter(
          (key) =>
            dto[key] !== undefined && JSON.stringify(dto[key]) !== JSON.stringify(currentDto[key]),
        );
        if (changed.length > 0) {
          throw new DomainError(
            'SCHEDULE_HAS_HISTORY',
            'Doses have been logged on this schedule, so its timing cannot be rewritten. Replace it instead: the old timing ends today and the new one starts tomorrow.',
            { fields: changed },
          );
        }
        if (merged.endDate && merged.endDate < lastLogged!) {
          throw new DomainError(
            'SCHEDULE_HAS_HISTORY',
            `Doses are logged on this schedule up to ${lastLogged}, so it cannot end before then.`,
            { lastLoggedDate: lastLogged },
          );
        }
      }
      const updated = await tx.schedule.update({
        where: { id },
        data: scheduleData(merged, today),
      });
      return toScheduleDto(updated, hasHistory, today);
    });
  }

  /**
   * Ends a schedule today and starts the new timing tomorrow (or on a later start date), so past
   * doses keep the times they were logged against.
   */
  async replace(user: AuthUser, id: string, dto: CreateScheduleDto): Promise<ScheduleDto> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.owned(user, id, tx);
      if (current.medication.archivedAt) {
        throw new DomainError(
          'MEDICATION_ARCHIVED',
          'Restore this medication before changing schedules.',
        );
      }
      const today = todayIn(user.timezone);
      const tomorrow = addDays(today, 1);
      const startDate = dto.startDate && dto.startDate > tomorrow ? dto.startDate : tomorrow;
      const data = scheduleData({ ...dto, startDate }, tomorrow);

      if (dateFromDb(current.startDate) > today) {
        await tx.schedule.delete({ where: { id } });
      } else {
        const currentEnd = current.endDate ? dateFromDb(current.endDate) : null;
        if (currentEnd === null || currentEnd > today) {
          await tx.schedule.update({ where: { id }, data: { endDate: dateToDb(today) } });
        }
      }
      const created = await tx.schedule.create({
        data: { medicationId: current.medicationId, ...data },
      });
      return toScheduleDto(created, false, today);
    });
  }

  /** Stops a schedule after today. A schedule that has not started yet is removed instead. */
  async end(
    user: AuthUser,
    id: string,
  ): Promise<{ deleted: boolean; schedule: ScheduleDto | null }> {
    const current = await this.owned(user, id);
    const today = todayIn(user.timezone);
    if (dateFromDb(current.startDate) > today) {
      await this.prisma.schedule.delete({ where: { id } });
      return { deleted: true, schedule: null };
    }
    const data: Prisma.ScheduleUpdateInput = {};
    const currentEnd = current.endDate ? dateFromDb(current.endDate) : null;
    if (currentEnd === null || currentEnd > today) data.endDate = dateToDb(today);
    const updated = await this.prisma.schedule.update({ where: { id }, data });
    const hasHistory = (await this.prisma.doseLog.count({ where: { scheduleId: id } })) > 0;
    return { deleted: false, schedule: toScheduleDto(updated, hasHistory, today) };
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    await this.owned(user, id);
    const logs = await this.prisma.doseLog.count({ where: { scheduleId: id } });
    if (logs > 0) {
      throw new DomainError(
        'SCHEDULE_HAS_HISTORY',
        'Doses have been logged on this schedule. End it instead so the history is kept.',
        { loggedDoses: logs },
      );
    }
    await this.prisma.schedule.delete({ where: { id } });
  }
}
