/**
 * Seeds two demo accounts with realistic medications and ~6 weeks of dose history, relative to
 * today so the data always looks current. Re-running replaces only the demo accounts.
 *
 *   npm run db:seed
 *
 * Demo sign-ins (also in the README):
 *   aisha@doseday.app / doseday-demo   Asia/Kuala_Lumpur, five medications, full history
 *   sam@doseday.app   / doseday-demo   Europe/London, one daily tablet and one as-needed
 */
import '../config/load-env.js';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { addDays, dateRange, dateToDb, todayIn, zonedInstant } from '../domain/dates.js';
import { slotStatus } from '../domain/dose-status.js';
import { type ScheduleRule, occurrencesForDates } from '../domain/schedule.js';
import { PrismaClient, type ScheduleKind } from '../generated/prisma/client.js';

export const DEMO_PASSWORD = 'doseday-demo';
const HISTORY_DAYS = 45;

/** Small deterministic PRNG (mulberry32) so every seed run tells the same story. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SeedSchedule {
  kind: ScheduleKind;
  times?: string[];
  daysOfWeek?: number[];
  intervalDays?: number;
  doseAmount: number;
  startOffset: number; // days relative to today (negative = in the past)
  endOffset?: number;
  maxPerDay?: number;
  minHoursBetween?: number;
  instructions?: string;
}

interface SeedMedication {
  name: string;
  strength?: string;
  form: 'TABLET' | 'CAPSULE' | 'LIQUID' | 'INHALER' | 'DROPS';
  unit: string;
  stock: number;
  refillLeadDays: number;
  colour: string;
  notes?: string;
  archived?: boolean;
  schedules: SeedSchedule[];
  /** Probability that a due dose was taken, skipped; the rest are missed. */
  takeRate: number;
  skipRate: number;
  /** As-needed doses per week, roughly. */
  asNeededPerWeek?: number;
  refills?: Array<{ offset: number; quantity: number; note?: string }>;
}

interface SeedUser {
  email: string;
  displayName: string;
  timezone: string;
  graceMinutes: number;
  seed: number;
  medications: SeedMedication[];
}

const USERS: SeedUser[] = [
  {
    email: 'aisha@doseday.app',
    displayName: 'Aisha Rahman',
    timezone: 'Asia/Kuala_Lumpur',
    graceMinutes: 60,
    seed: 2026,
    medications: [
      {
        name: 'Metformin',
        strength: '500 mg',
        form: 'TABLET',
        unit: 'tablet',
        stock: 46,
        refillLeadDays: 7,
        colour: '#0f766e',
        notes: 'Repeat prescription from Klinik Mutiara. Take with breakfast and dinner.',
        schedules: [
          {
            kind: 'DAILY',
            times: ['08:00', '20:00'],
            doseAmount: 1,
            startOffset: -120,
            instructions: 'With food',
          },
        ],
        takeRate: 0.93,
        skipRate: 0.02,
        refills: [
          { offset: -38, quantity: 60, note: '30-day supply' },
          { offset: -8, quantity: 60, note: '30-day supply' },
        ],
      },
      {
        name: 'Atorvastatin',
        strength: '20 mg',
        form: 'TABLET',
        unit: 'tablet',
        stock: 6,
        refillLeadDays: 5,
        colour: '#7c3aed',
        schedules: [
          {
            kind: 'DAILY',
            times: ['21:30'],
            doseAmount: 1,
            startOffset: -200,
            instructions: 'At bedtime',
          },
        ],
        takeRate: 0.9,
        skipRate: 0.01,
        refills: [{ offset: -24, quantity: 28 }],
      },
      {
        name: 'Vitamin D3',
        strength: '25 mcg (1000 IU)',
        form: 'CAPSULE',
        unit: 'capsule',
        stock: 12,
        refillLeadDays: 14,
        colour: '#d97706',
        schedules: [
          { kind: 'WEEKLY', times: ['09:00'], daysOfWeek: [1, 4], doseAmount: 2, startOffset: -90 },
        ],
        takeRate: 0.88,
        skipRate: 0.04,
      },
      {
        name: 'Ferrous fumarate',
        strength: '200 mg',
        form: 'TABLET',
        unit: 'tablet',
        stock: 30,
        refillLeadDays: 7,
        colour: '#b91c1c',
        notes: 'Every other day is gentler on the stomach. Not with tea or coffee.',
        schedules: [
          {
            kind: 'INTERVAL',
            times: ['10:30'],
            intervalDays: 2,
            doseAmount: 1,
            startOffset: -60,
            instructions: 'Empty stomach, with orange juice',
          },
        ],
        takeRate: 0.85,
        skipRate: 0.05,
      },
      {
        name: 'Paracetamol',
        strength: '500 mg',
        form: 'TABLET',
        unit: 'tablet',
        stock: 18,
        refillLeadDays: 3,
        colour: '#2563eb',
        schedules: [
          {
            kind: 'AS_NEEDED',
            doseAmount: 2,
            startOffset: -120,
            maxPerDay: 4,
            minHoursBetween: 4,
            instructions: 'For headaches; no more than 4 doses in 24 hours',
          },
        ],
        takeRate: 1,
        skipRate: 0,
        asNeededPerWeek: 2,
      },
      {
        name: 'Amoxicillin',
        strength: '500 mg',
        form: 'CAPSULE',
        unit: 'capsule',
        stock: 0,
        refillLeadDays: 0,
        colour: '#475569',
        notes: 'Seven-day course for a chest infection.',
        archived: true,
        schedules: [
          {
            kind: 'DAILY',
            times: ['08:00', '14:00', '20:00'],
            doseAmount: 1,
            startOffset: -30,
            endOffset: -24,
          },
        ],
        takeRate: 0.97,
        skipRate: 0,
      },
    ],
  },
  {
    email: 'sam@doseday.app',
    displayName: 'Sam Okafor',
    timezone: 'Europe/London',
    graceMinutes: 90,
    seed: 7,
    medications: [
      {
        name: 'Levothyroxine',
        strength: '50 mcg',
        form: 'TABLET',
        unit: 'tablet',
        stock: 21,
        refillLeadDays: 7,
        colour: '#0891b2',
        schedules: [
          {
            kind: 'DAILY',
            times: ['07:00'],
            doseAmount: 1,
            startOffset: -60,
            instructions: '30 minutes before breakfast',
          },
        ],
        takeRate: 0.96,
        skipRate: 0,
      },
      {
        name: 'Salbutamol inhaler',
        strength: '100 mcg/puff',
        form: 'INHALER',
        unit: 'puff',
        stock: 140,
        refillLeadDays: 10,
        colour: '#16a34a',
        schedules: [
          { kind: 'AS_NEEDED', doseAmount: 2, startOffset: -60, maxPerDay: 4, minHoursBetween: 4 },
        ],
        takeRate: 1,
        skipRate: 0,
        asNeededPerWeek: 3,
      },
    ],
  },
];

async function seedUser(prisma: PrismaClient, spec: SeedUser, passwordHash: string, now: Date) {
  const random = rng(spec.seed);
  const today = todayIn(spec.timezone, now);
  await prisma.user.deleteMany({ where: { email: spec.email } });
  const user = await prisma.user.create({
    data: {
      email: spec.email,
      passwordHash,
      displayName: spec.displayName,
      timezone: spec.timezone,
      graceMinutes: spec.graceMinutes,
    },
  });

  let logCount = 0;
  for (const med of spec.medications) {
    const medication = await prisma.medication.create({
      data: {
        userId: user.id,
        name: med.name,
        strength: med.strength ?? null,
        form: med.form,
        unit: med.unit,
        stockQuantity: med.stock,
        refillLeadDays: med.refillLeadDays,
        colour: med.colour,
        notes: med.notes ?? null,
        archivedAt: med.archived ? new Date(now.getTime() - 20 * 86_400_000) : null,
      },
    });

    for (const s of med.schedules) {
      const startDate = addDays(today, s.startOffset);
      const endDate = s.endOffset === undefined ? null : addDays(today, s.endOffset);
      const schedule = await prisma.schedule.create({
        data: {
          medicationId: medication.id,
          kind: s.kind,
          times: s.times ?? [],
          daysOfWeek: s.daysOfWeek ?? [],
          intervalDays: s.intervalDays ?? null,
          doseAmount: s.doseAmount,
          startDate: dateToDb(startDate),
          endDate: endDate ? dateToDb(endDate) : null,
          maxPerDay: s.maxPerDay ?? null,
          minHoursBetween: s.minHoursBetween ?? null,
          instructions: s.instructions ?? null,
        },
      });
      const rule: ScheduleRule = {
        id: schedule.id,
        medicationId: medication.id,
        kind: s.kind,
        times: schedule.times,
        daysOfWeek: schedule.daysOfWeek,
        intervalDays: schedule.intervalDays,
        doseAmount: s.doseAmount,
        startDate,
        endDate,
        maxPerDay: s.maxPerDay ?? null,
        minHoursBetween: s.minHoursBetween ?? null,
      };
      const history = dateRange(addDays(today, -(HISTORY_DAYS - 1)), today);

      if (s.kind === 'AS_NEEDED') {
        // A couple of doses a week, at plausible daytime hours, respecting the limits.
        const perDay = (med.asNeededPerWeek ?? 0) / 7;
        for (const date of history) {
          if (date < startDate || random() > perDay) continue;
          const hour = 9 + Math.floor(random() * 10);
          const takenAt = zonedInstant(
            date,
            `${String(hour).padStart(2, '0')}:${random() < 0.5 ? '15' : '40'}`,
            spec.timezone,
          );
          if (takenAt > now) continue;
          await prisma.doseLog.create({
            data: {
              userId: user.id,
              medicationId: medication.id,
              scheduleId: schedule.id,
              status: 'TAKEN',
              takenAt,
              amount: s.doseAmount,
              stockDeducted: s.doseAmount,
              note: random() < 0.3 ? 'Tension headache' : null,
            },
          });
          logCount += 1;
        }
        continue;
      }

      for (const occ of occurrencesForDates([rule], history, spec.timezone)) {
        const status = slotStatus({ at: occ.at, log: null, now, graceMinutes: spec.graceMinutes });
        if (status === 'upcoming' || status === 'due') continue; // leave today's open doses open
        const roll = random();
        if (roll < med.takeRate) {
          const late = random() < 0.08;
          const offsetMinutes = late
            ? 70 + Math.floor(random() * 120)
            : Math.floor(random() * 50) - 15;
          const takenAt = new Date(
            Math.min(occ.at.getTime() + offsetMinutes * 60_000, now.getTime()),
          );
          await prisma.doseLog.create({
            data: {
              userId: user.id,
              medicationId: medication.id,
              scheduleId: schedule.id,
              scheduledFor: occ.at,
              status: 'TAKEN',
              takenAt,
              amount: occ.amount,
              stockDeducted: occ.amount,
            },
          });
          logCount += 1;
        } else if (roll < med.takeRate + med.skipRate) {
          await prisma.doseLog.create({
            data: {
              userId: user.id,
              medicationId: medication.id,
              scheduleId: schedule.id,
              scheduledFor: occ.at,
              status: 'SKIPPED',
              takenAt: null,
              amount: occ.amount,
              note: random() < 0.5 ? 'Felt nauseous' : 'Away from home',
            },
          });
          logCount += 1;
        }
        // otherwise: missed (no log)
      }
    }

    for (const refill of med.refills ?? []) {
      await prisma.refill.create({
        data: {
          medicationId: medication.id,
          quantity: refill.quantity,
          refilledOn: dateToDb(addDays(today, refill.offset)),
          note: refill.note ?? null,
        },
      });
    }
  }
  return { email: spec.email, medications: spec.medications.length, logs: logCount };
}

export async function seed(databaseUrl: string, now: Date = new Date(), bcryptRounds = 10) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, bcryptRounds);
    const results = [];
    for (const spec of USERS) results.push(await seedUser(prisma, spec, passwordHash, now));
    return results;
  } finally {
    await prisma.$disconnect();
  }
}

const isMain = process.argv[1]?.match(/seed\.(ts|js)$/);
if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env first.');
    process.exit(1);
  }
  seed(url)
    .then((results) => {
      for (const r of results)
        console.info(`Seeded ${r.email}: ${r.medications} medications, ${r.logs} dose logs`);
      console.info(`Demo password for both accounts: ${DEMO_PASSWORD}`);
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exit(1);
    });
}
