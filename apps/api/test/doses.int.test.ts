import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMedication,
  createTestApp,
  daysAgo,
  midnightToday,
  resetDatabase,
  signUp,
  tomorrow,
  type TestUser,
} from './helpers.js';

let app: INestApplication<App>;
let user: TestUser;

const stockOf = async (u: TestUser, id: string) =>
  (await u.get(`/api/medications/${id}`).expect(200)).body.stockQuantity as number;

beforeAll(async () => {
  await resetDatabase();
  app = await createTestApp();
  user = await signUp(app);
});
afterAll(() => app.close());

describe('scheduled doses', () => {
  it('takes, refuses repeats, undoes and restores stock exactly', async () => {
    const { medicationId, scheduleId } = await createMedication(user, { stockQuantity: 10 });
    const slot = { scheduleId, scheduledFor: midnightToday() };

    const taken = await user
      .post('/api/doses/slot', { ...slot, action: 'take', note: 'with breakfast' })
      .expect(200);
    expect(taken.body).toMatchObject({
      status: expect.stringMatching(/^taken/),
      time: '00:00',
      log: { status: 'TAKEN', note: 'with breakfast' },
      canLog: true,
    });
    expect(await stockOf(user, medicationId)).toBe(9);

    const again = await user.post('/api/doses/slot', { ...slot, action: 'take' }).expect(409);
    expect(again.body.error.code).toBe('ALREADY_TAKEN');
    const skip = await user.post('/api/doses/slot', { ...slot, action: 'skip' }).expect(409);
    expect(skip.body.error.code).toBe('UNDO_FIRST');

    const undone = await user.post('/api/doses/slot', { ...slot, action: 'undo' }).expect(200);
    expect(undone.body.log).toBeNull();
    expect(await stockOf(user, medicationId)).toBe(10);

    await user.post('/api/doses/slot', { ...slot, action: 'undo' }).expect(409);
  });

  it('lets a skipped dose be taken later and only then deducts stock', async () => {
    const { medicationId, scheduleId } = await createMedication(user, { stockQuantity: 4 });
    const slot = { scheduleId, scheduledFor: midnightToday() };
    const skipped = await user
      .post('/api/doses/slot', { ...slot, action: 'skip', note: 'nauseous' })
      .expect(200);
    expect(skipped.body.status).toBe('skipped');
    expect(await stockOf(user, medicationId)).toBe(4);
    const taken = await user.post('/api/doses/slot', { ...slot, action: 'take' }).expect(200);
    expect(taken.body.log).toMatchObject({ status: 'TAKEN', note: 'nauseous' });
    expect(await stockOf(user, medicationId)).toBe(3);
  });

  it('never drives stock below zero and gives back only what it took', async () => {
    const { medicationId, scheduleId } = await createMedication(
      user,
      { stockQuantity: 0.5 },
      { kind: 'DAILY', times: ['00:00'], doseAmount: 1, startDate: daysAgo(5) },
    );
    const slot = { scheduleId, scheduledFor: midnightToday() };
    await user.post('/api/doses/slot', { ...slot, action: 'take' }).expect(200);
    expect(await stockOf(user, medicationId)).toBe(0);
    await user.post('/api/doses/slot', { ...slot, action: 'undo' }).expect(200);
    expect(await stockOf(user, medicationId)).toBe(0.5);
  });

  it('rejects times that are not slots, future days, and back-fills older than 30 days', async () => {
    const { scheduleId } = await createMedication(
      user,
      {},
      { kind: 'DAILY', times: ['00:00'], doseAmount: 1, startDate: daysAgo(60) },
    );
    const notSlot = await user
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: midnightToday().replace('00:00:00', '00:30:00'),
        action: 'take',
      })
      .expect(422);
    expect(notSlot.body.error.code).toBe('NOT_A_SLOT');

    const future = await user
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: `${tomorrow()}T00:00:00.000Z`,
        action: 'take',
      })
      .expect(422);
    expect(future.body.error.code).toBe('SLOT_IN_FUTURE');

    const old = await user
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: `${daysAgo(30)}T00:00:00.000Z`,
        action: 'take',
      })
      .expect(422);
    expect(old.body.error.code).toBe('SLOT_TOO_OLD');

    await user
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: `${daysAgo(29)}T00:00:00.000Z`,
        action: 'take',
      })
      .expect(200);
  });

  it('rejects a takenAt in the future and an invalid action', async () => {
    const { scheduleId } = await createMedication(user);
    const later = new Date(Date.now() + 3_600_000).toISOString();
    await user
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: midnightToday(),
        action: 'take',
        takenAt: later,
      })
      .expect(422);
    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'eat' })
      .expect(422);
  });

  it('refuses doses for archived medications', async () => {
    const { medicationId, scheduleId } = await createMedication(user);
    await user.post(`/api/medications/${medicationId}/archive`).expect(200);
    const res = await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(409);
    expect(res.body.error.code).toBe('MEDICATION_ARCHIVED');
  });
});

describe('as-needed doses', () => {
  it('enforces the minimum gap and the 24-hour maximum with the next allowed time', async () => {
    const { medicationId, scheduleId } = await createMedication(
      user,
      { stockQuantity: 20 },
      {
        kind: 'AS_NEEDED',
        doseAmount: 2,
        maxPerDay: 2,
        minHoursBetween: 4,
        startDate: daysAgo(10),
      },
    );
    const first = await user
      .post('/api/doses/as-needed', { scheduleId, note: 'headache' })
      .expect(201);
    expect(first.body).toMatchObject({
      asNeeded: true,
      amount: 2,
      status: 'TAKEN',
      scheduledFor: null,
      note: 'headache',
    });
    expect(await stockOf(user, medicationId)).toBe(18);

    const tooSoon = await user.post('/api/doses/as-needed', { scheduleId }).expect(409);
    expect(tooSoon.body.error.code).toBe('AS_NEEDED_TOO_SOON');
    expect(new Date(tooSoon.body.error.details.nextAllowedAt).getTime()).toBeGreaterThan(
      Date.now() + 3.9 * 3_600_000,
    );

    const fiveHoursAgo = new Date(Date.now() - 5 * 3_600_000).toISOString();
    await user
      .post('/api/doses/as-needed', { scheduleId, takenAt: fiveHoursAgo, amount: 1 })
      .expect(201);

    const third = await user
      .post('/api/doses/as-needed', {
        scheduleId,
        takenAt: new Date(Date.now() - 10 * 3_600_000).toISOString(),
      })
      .expect(409);
    expect(third.body.error.code).toBe('AS_NEEDED_DAILY_LIMIT');

    const today = await user.get('/api/today').expect(200);
    const row = today.body.asNeeded.find(
      (a: { scheduleId: string }) => a.scheduleId === scheduleId,
    );
    expect(row).toMatchObject({
      takenInLast24h: 2,
      allowedNow: false,
      maxPerDay: 2,
      minHoursBetween: 4,
    });
    expect(row.nextAllowedAt).not.toBeNull();
  });

  it('undoes an as-needed dose by id and returns its stock', async () => {
    const { medicationId, scheduleId } = await createMedication(
      user,
      { stockQuantity: 5 },
      { kind: 'AS_NEEDED', doseAmount: 1, maxPerDay: 4, minHoursBetween: 0, startDate: daysAgo(1) },
    );
    const log = await user.post('/api/doses/as-needed', { scheduleId }).expect(201);
    expect(await stockOf(user, medicationId)).toBe(4);
    await user.del(`/api/doses/${log.body.id}`).expect(204);
    expect(await stockOf(user, medicationId)).toBe(5);
    await user.del(`/api/doses/${log.body.id}`).expect(404);
  });

  it('keeps the two kinds of dose on their own endpoints', async () => {
    const timed = await createMedication(user);
    const prn = await createMedication(
      user,
      {},
      { kind: 'AS_NEEDED', doseAmount: 1, maxPerDay: 4, minHoursBetween: 4 },
    );
    const a = await user.post('/api/doses/as-needed', { scheduleId: timed.scheduleId }).expect(422);
    expect(a.body.error.code).toBe('NOT_AS_NEEDED');
    const b = await user
      .post('/api/doses/slot', {
        scheduleId: prn.scheduleId,
        scheduledFor: midnightToday(),
        action: 'take',
      })
      .expect(422);
    expect(b.body.error.code).toBe('NOT_A_SLOT');
  });
});

describe('today and history', () => {
  it('summarises the day and lists history newest first', async () => {
    const fresh = await signUp(app);
    const { scheduleId } = await createMedication(
      fresh,
      { name: 'Twice', stockQuantity: 3 },
      { kind: 'DAILY', times: ['00:00', '23:59'], doseAmount: 1, startDate: daysAgo(3) },
    );
    await fresh
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(200);
    await fresh
      .post('/api/doses/slot', {
        scheduleId,
        scheduledFor: `${daysAgo(1)}T00:00:00.000Z`,
        action: 'skip',
      })
      .expect(200);

    const today = await fresh.get('/api/today').expect(200);
    expect(today.body.summary).toMatchObject({ total: 2, taken: 1 });
    expect(today.body.slots.map((s: { time: string }) => s.time)).toEqual(['00:00', '23:59']);
    expect(today.body.refillAlerts[0]).toMatchObject({
      medicationName: 'Twice',
      forecast: { status: expect.stringMatching(/out|refill_now|soon/) },
    });

    const yesterday = await fresh.get(`/api/today?date=${daysAgo(1)}`).expect(200);
    expect(yesterday.body.slots.map((s: { status: string }) => s.status)).toEqual([
      'skipped',
      'missed',
    ]);
    await fresh.get('/api/today?date=2026-13-01').expect(422);

    const history = await fresh.get('/api/doses').expect(200);
    expect(history.body.map((d: { status: string }) => d.status)).toEqual(['TAKEN', 'SKIPPED']);
    expect(history.body[0]).toMatchObject({ medicationName: 'Twice', asNeeded: false });
    await fresh.get(`/api/doses?from=${tomorrow()}&to=${daysAgo(1)}`).expect(422);
  });

  it('uses the user time zone to decide which day a slot belongs to', async () => {
    const kl = await signUp(app, 'Pacific/Kiritimati'); // UTC+14: "today" there is usually tomorrow in UTC
    await createMedication(kl, {}, { kind: 'DAILY', times: ['09:00'], doseAmount: 1 });
    const res = await kl.get('/api/today').expect(200);
    expect(res.body.timezone).toBe('Pacific/Kiritimati');
    const [slot] = res.body.slots;
    // 09:00 at UTC+14 is 19:00 UTC the previous calendar day.
    expect(slot.scheduledFor).toMatch(/T19:00:00\.000Z$/);
  });
});
