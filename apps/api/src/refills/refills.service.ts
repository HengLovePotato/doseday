import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError, notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { num } from '../common/mappers.js';
import { dateFromDb, dateToDb, isIsoDate, todayIn } from '../domain/dates.js';
import { DomainError } from '../domain/errors.js';
import { toHundredths } from '../domain/money.js';
import type { Refill } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ForecastService } from './forecast.service.js';
import type { CreateRefillDto, ForecastRowDto, RefillDto, RefillResultDto } from './refills.dto.js';

const STATUS_ORDER = { out: 0, refill_now: 1, soon: 2, ok: 3, no_schedule: 4 } as const;

export function toRefillDto(r: Refill): RefillDto {
  return {
    id: r.id,
    medicationId: r.medicationId,
    quantity: num(r.quantity),
    refilledOn: dateFromDb(r.refilledOn),
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  };
}

@Injectable()
export class RefillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly forecasts: ForecastService,
  ) {}

  async list(user: AuthUser, medicationId: string): Promise<RefillDto[]> {
    const medication = await this.prisma.medication.findFirst({
      where: { id: medicationId, userId: user.id },
    });
    if (!medication) throw notFound('Medication');
    const refills = await this.prisma.refill.findMany({
      where: { medicationId },
      orderBy: [{ refilledOn: 'desc' }, { createdAt: 'desc' }],
    });
    return refills.map(toRefillDto);
  }

  /** Records a refill and adds its quantity to stock, atomically. */
  async create(
    user: AuthUser,
    medicationId: string,
    dto: CreateRefillDto,
  ): Promise<RefillResultDto> {
    const refilledOn = dto.refilledOn ?? todayIn(user.timezone);
    if (!isIsoDate(refilledOn)) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'refilledOn is not a real date.',
      );
    }
    if (refilledOn > todayIn(user.timezone)) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'A refill cannot be dated in the future.',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const medication = await tx.medication.findFirst({
        where: { id: medicationId, userId: user.id },
      });
      if (!medication) throw notFound('Medication');
      const refill = await tx.refill.create({
        data: {
          medicationId,
          quantity: dto.quantity,
          refilledOn: dateToDb(refilledOn),
          note: dto.note?.trim() || null,
        },
      });
      const updated = await tx.medication.update({
        where: { id: medicationId },
        data: { stockQuantity: { increment: dto.quantity } },
      });
      return { refill: toRefillDto(refill), stockQuantity: num(updated.stockQuantity) };
    });
  }

  /** Deletes a refill entered by mistake and takes its quantity back out of stock. */
  async remove(user: AuthUser, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const refill = await tx.refill.findFirst({ where: { id, medication: { userId: user.id } } });
      if (!refill) throw notFound('Refill');
      await tx.$queryRaw`SELECT id FROM medications WHERE id = ${refill.medicationId}::uuid FOR UPDATE`;
      const medication = await tx.medication.findUniqueOrThrow({
        where: { id: refill.medicationId },
      });
      if (toHundredths(medication.stockQuantity) < toHundredths(refill.quantity)) {
        throw new DomainError(
          'INSUFFICIENT_STOCK',
          'Some of this refill has already been used, so it cannot be removed. Adjust the stock count instead.',
          { stockQuantity: num(medication.stockQuantity), refillQuantity: num(refill.quantity) },
        );
      }
      await tx.refill.delete({ where: { id } });
      await tx.medication.update({
        where: { id: refill.medicationId },
        data: { stockQuantity: { decrement: refill.quantity } },
      });
    });
  }

  /** Refill forecast for every active medication, most urgent first. */
  async forecastAll(user: AuthUser): Promise<ForecastRowDto[]> {
    const medications = await this.prisma.medication.findMany({
      where: { userId: user.id, archivedAt: null },
      include: { schedules: true },
      orderBy: { name: 'asc' },
    });
    const forecasts = await this.forecasts.forecast(user, medications);
    return medications
      .map((m) => ({
        medicationId: m.id,
        name: m.name,
        strength: m.strength,
        unit: m.unit,
        colour: m.colour,
        refillLeadDays: m.refillLeadDays,
        forecast: forecasts.get(m.id)!,
      }))
      .sort(
        (a, b) =>
          STATUS_ORDER[a.forecast.status] - STATUS_ORDER[b.forecast.status] ||
          (a.forecast.refillBy ?? '9999').localeCompare(b.forecast.refillBy ?? '9999') ||
          a.name.localeCompare(b.name),
      );
  }
}
