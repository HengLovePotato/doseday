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
  today,
  tomorrow,
  type TestUser,
} from './helpers.js';

let app: INestApplication<App>;
let user: TestUser;

beforeAll(async () => {
  await resetDatabase();
  app = await createTestApp();
  user = await signUp(app);
});
afterAll(() => app.close());

describe('schedules', () => {
  it('adds weekly, interval and as-needed schedules with their own rules', async () => {
    const { medicationId } = await createMedication(user, {}, null);
    const weekly = await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'WEEKLY',
        times: ['09:00'],
        daysOfWeek: [7, 1],
        doseAmount: 2,
        intervalDays: 3,
      })
      .expect(201);
    expect(weekly.body).toMatchObject({
      kind: 'WEEKLY',
      daysOfWeek: [1, 7],
      intervalDays: null,
      doseAmount: 2,
    });

    const interval = await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'INTERVAL',
        times: ['10:00'],
        intervalDays: 3,
        doseAmount: 1,
      })
      .expect(201);
    expect(interval.body.intervalDays).toBe(3);

    const prn = await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'AS_NEEDED',
        doseAmount: 1,
        maxPerDay: 3,
        minHoursBetween: 6,
        times: ['08:00'],
      })
      .expect(201);
    expect(prn.body).toMatchObject({ times: [], maxPerDay: 3, minHoursBetween: 6 });

    const bad = await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'INTERVAL',
        times: ['10:00'],
        doseAmount: 1,
      })
      .expect(422);
    expect(bad.body.error.code).toBe('INVALID_SCHEDULE');
    await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'DAILY',
        times: ['25:00'],
        doseAmount: 1,
      })
      .expect(422);
    await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'DAILY',
        times: ['08:00'],
        doseAmount: 1,
        startDate: '2026-02-30',
      })
      .expect(422);
  });

  it('edits timing freely until a dose is logged', async () => {
    const { scheduleId } = await createMedication(user);
    const res = await user
      .patch(`/api/schedules/${scheduleId}`, { times: ['00:00', '12:00'] })
      .expect(200);
    expect(res.body.times).toEqual(['00:00', '12:00']);

    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(200);
    const blocked = await user
      .patch(`/api/schedules/${scheduleId}`, { times: ['06:00'] })
      .expect(409);
    expect(blocked.body.error).toMatchObject({
      code: 'SCHEDULE_HAS_HISTORY',
      details: { fields: ['times'] },
    });

    const allowed = await user
      .patch(`/api/schedules/${scheduleId}`, { doseAmount: 2, instructions: 'With water' })
      .expect(200);
    expect(allowed.body).toMatchObject({
      doseAmount: 2,
      instructions: 'With water',
      hasHistory: true,
    });
  });

  it('will not end a schedule before its last logged dose', async () => {
    const { scheduleId } = await createMedication(user);
    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'skip' })
      .expect(200);
    const res = await user
      .patch(`/api/schedules/${scheduleId}`, { endDate: daysAgo(1) })
      .expect(409);
    expect(res.body.error.details.lastLoggedDate).toBe(today());
    await user.patch(`/api/schedules/${scheduleId}`, { endDate: today() }).expect(200);
  });

  it('replaces a schedule: the old one ends today and the new timing starts tomorrow', async () => {
    const { medicationId, scheduleId } = await createMedication(user);
    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(200);
    const created = await user
      .post(`/api/schedules/${scheduleId}/replace`, {
        kind: 'DAILY',
        times: ['07:30'],
        doseAmount: 1,
        startDate: daysAgo(3),
      })
      .expect(201);
    expect(created.body).toMatchObject({
      times: ['07:30'],
      startDate: tomorrow(),
      activeToday: false,
    });
    const detail = await user.get(`/api/medications/${medicationId}`).expect(200);
    const old = detail.body.schedules.find((s: { id: string }) => s.id === scheduleId);
    expect(old).toMatchObject({ endDate: today(), hasHistory: true });
    const todayView = await user.get('/api/today').expect(200);
    expect(
      todayView.body.slots.find((s: { scheduleId: string }) => s.scheduleId === scheduleId).status,
    ).toMatch(/^taken/);
  });

  it('refuses to delete a schedule with history but can end it', async () => {
    const { scheduleId } = await createMedication(user);
    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(200);
    const res = await user.del(`/api/schedules/${scheduleId}`).expect(409);
    expect(res.body.error).toMatchObject({
      code: 'SCHEDULE_HAS_HISTORY',
      details: { loggedDoses: 1 },
    });
    const ended = await user.post(`/api/schedules/${scheduleId}/end`).expect(200);
    expect(ended.body).toMatchObject({ deleted: false, schedule: { endDate: today() } });
  });

  it('deletes a schedule without history, and ending a future schedule removes it', async () => {
    const { scheduleId } = await createMedication(user);
    await user.del(`/api/schedules/${scheduleId}`).expect(204);
    const { medicationId } = await createMedication(user, {}, null);
    const future = await user
      .post(`/api/medications/${medicationId}/schedules`, {
        kind: 'DAILY',
        times: ['08:00'],
        doseAmount: 1,
        startDate: tomorrow(),
      })
      .expect(201);
    const ended = await user.post(`/api/schedules/${future.body.id}/end`).expect(200);
    expect(ended.body).toEqual({ deleted: true, schedule: null });
  });

  it('hides schedules of other users', async () => {
    const other = await signUp(app);
    const { scheduleId } = await createMedication(user);
    await other.patch(`/api/schedules/${scheduleId}`, { doseAmount: 3 }).expect(404);
    await other.del(`/api/schedules/${scheduleId}`).expect(404);
    await other
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(404);
  });
});
