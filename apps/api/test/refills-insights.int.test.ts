import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMedication,
  createTestApp,
  daysAgo,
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

describe('refills', () => {
  it('adds stock, lists newest first and removes a mistaken refill', async () => {
    const { medicationId } = await createMedication(user, { stockQuantity: 2 });
    const first = await user
      .post(`/api/medications/${medicationId}/refills`, {
        quantity: 30,
        refilledOn: daysAgo(3),
        note: 'Pharmacy',
      })
      .expect(201);
    expect(first.body).toMatchObject({
      stockQuantity: 32,
      refill: { quantity: 30, refilledOn: daysAgo(3), note: 'Pharmacy' },
    });
    const second = await user
      .post(`/api/medications/${medicationId}/refills`, { quantity: 10 })
      .expect(201);
    expect(second.body.refill.refilledOn).toBe(today());

    const list = await user.get(`/api/medications/${medicationId}/refills`).expect(200);
    expect(list.body.map((r: { quantity: number }) => r.quantity)).toEqual([10, 30]);

    await user.del(`/api/refills/${second.body.refill.id}`).expect(204);
    expect(
      (await user.get(`/api/medications/${medicationId}`).expect(200)).body.stockQuantity,
    ).toBe(32);
  });

  it('refuses future refills and removal of a refill that has been used up', async () => {
    const { medicationId } = await createMedication(user, { stockQuantity: 0 });
    await user
      .post(`/api/medications/${medicationId}/refills`, { quantity: 5, refilledOn: tomorrow() })
      .expect(422);
    const refill = await user
      .post(`/api/medications/${medicationId}/refills`, { quantity: 5 })
      .expect(201);
    await user.patch(`/api/medications/${medicationId}`, { stockQuantity: 3 }).expect(200);
    const res = await user.del(`/api/refills/${refill.body.refill.id}`).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('orders the forecast by urgency', async () => {
    const fresh = await signUp(app);
    await createMedication(fresh, { name: 'Plenty', stockQuantity: 500 });
    await createMedication(fresh, { name: 'Empty', stockQuantity: 0 });
    await createMedication(fresh, { name: 'Low', stockQuantity: 4, refillLeadDays: 7 });
    await createMedication(fresh, { name: 'Unscheduled', stockQuantity: 4 }, null);
    const res = await fresh.get('/api/refills/forecast').expect(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual([
      'Empty',
      'Low',
      'Plenty',
      'Unscheduled',
    ]);
    expect(res.body.map((r: { forecast: { status: string } }) => r.forecast.status)).toEqual([
      'out',
      'refill_now',
      'ok',
      'no_schedule',
    ]);
  });
});

describe('adherence insights', () => {
  it('reports totals, a day-by-day breakdown, per-medication rates and streaks', async () => {
    const fresh = await signUp(app);
    const { scheduleId, medicationId } = await createMedication(
      fresh,
      { name: 'Daily' },
      { kind: 'DAILY', times: ['00:00'], doseAmount: 1, startDate: daysAgo(4) },
    );
    for (const n of [3, 2, 1, 0]) {
      await fresh
        .post('/api/doses/slot', {
          scheduleId,
          scheduledFor: `${daysAgo(n)}T00:00:00.000Z`,
          action: 'take',
        })
        .expect(200);
    }
    const res = await fresh.get('/api/insights/adherence?days=7').expect(200);
    expect(res.body).toMatchObject({
      days: 7,
      from: daysAgo(6),
      to: today(),
      currentStreak: 4,
      longestStreak: 4,
    });
    expect(res.body.totals).toMatchObject({ due: 5, taken: 4, missed: 1, rate: 0.8 });
    expect(res.body.daily).toHaveLength(7);
    expect(res.body.daily.map((d: { status: string }) => d.status)).toEqual([
      'none',
      'none',
      'missed',
      'complete',
      'complete',
      'complete',
      'complete',
    ]);
    expect(res.body.medications).toEqual([
      expect.objectContaining({ medicationId, name: 'Daily', rate: 0.8 }),
    ]);
  });

  it('only accepts 7, 30 or 90 days', async () => {
    await user.get('/api/insights/adherence?days=10').expect(422);
    const res = await user.get('/api/insights/adherence').expect(200);
    expect(res.body.days).toBe(30);
  });
});
