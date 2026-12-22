import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMedication,
  createTestApp,
  midnightToday,
  resetDatabase,
  signUp,
  sql,
  today,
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

describe('medications', () => {
  it('creates a medication with its first schedule and a forecast', async () => {
    const res = await user
      .post('/api/medications', {
        name: '  Lisinopril ',
        strength: '10 mg',
        stockQuantity: 30,
        colour: '#AA00CC',
        schedule: { kind: 'DAILY', times: ['21:00', '08:00'], doseAmount: 1 },
      })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Lisinopril',
      strength: '10 mg',
      colour: '#aa00cc',
      stockQuantity: 30,
      form: 'TABLET',
      unit: 'tablet',
    });
    expect(res.body.schedules[0]).toMatchObject({
      kind: 'DAILY',
      times: ['08:00', '21:00'],
      startDate: today(),
      hasHistory: false,
      activeToday: true,
    });
    expect(res.body.forecast).toMatchObject({ dailyUse: 2, status: expect.any(String) });
    expect(res.body.adherence30).toMatchObject({
      due: expect.any(Number),
      rate: expect.anything(),
    });
  });

  it('rejects a second medication with the same name in any case', async () => {
    const res = await user.post('/api/medications', { name: 'LISINOPRIL' }).expect(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('rolls back the medication when its schedule is invalid', async () => {
    const res = await user
      .post('/api/medications', {
        name: 'Ibuprofen',
        schedule: { kind: 'AS_NEEDED', doseAmount: 1 },
      })
      .expect(422);
    expect(res.body.error.code).toBe('INVALID_SCHEDULE');
    expect(await sql(`SELECT id FROM medications WHERE name = 'Ibuprofen'`)).toHaveLength(0);
  });

  it('validates fields', async () => {
    const res = await user
      .post('/api/medications', { name: '', stockQuantity: -1, colour: 'red', form: 'PILL' })
      .expect(422);
    const fields = res.body.error.details.fields.map((f: { field: string }) => f.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'stockQuantity', 'colour', 'form']));
  });

  it('lists active medications alphabetically and hides archived ones unless asked', async () => {
    const { medicationId } = await createMedication(user, { name: 'Aspirin' });
    let list = await user.get('/api/medications').expect(200);
    expect(list.body.map((m: { name: string }) => m.name)).toEqual(['Aspirin', 'Lisinopril']);

    const archived = await user.post(`/api/medications/${medicationId}/archive`).expect(200);
    expect(archived.body.archivedAt).not.toBeNull();
    expect(archived.body.forecast).toBeNull();
    list = await user.get('/api/medications').expect(200);
    expect(list.body.map((m: { name: string }) => m.name)).toEqual(['Lisinopril']);
    list = await user.get('/api/medications?includeArchived=true').expect(200);
    expect(list.body).toHaveLength(2);

    const today = await user.get('/api/today').expect(200);
    expect(
      today.body.slots.some((s: { medicationId: string }) => s.medicationId === medicationId),
    ).toBe(false);
    await user.post(`/api/medications/${medicationId}/restore`).expect(200);
  });

  it('corrects the stock count and edits details', async () => {
    const { medicationId } = await createMedication(user, { name: 'Omeprazole', stockQuantity: 5 });
    const res = await user
      .patch(`/api/medications/${medicationId}`, {
        stockQuantity: 12.5,
        notes: '  Before breakfast ',
        strength: '',
      })
      .expect(200);
    expect(res.body).toMatchObject({
      stockQuantity: 12.5,
      notes: 'Before breakfast',
      strength: null,
    });
  });

  it('keeps users apart: another user gets 404, malformed ids get 404', async () => {
    const other = await signUp(app);
    const { medicationId } = await createMedication(user, { name: 'Private' });
    await other.get(`/api/medications/${medicationId}`).expect(404);
    await other.patch(`/api/medications/${medicationId}`, { name: 'Mine' }).expect(404);
    await other.del(`/api/medications/${medicationId}`).expect(404);
    await other.post(`/api/medications/${medicationId}/refills`, { quantity: 5 }).expect(404);
    await user.get('/api/medications/not-a-uuid').expect(404);
    const list = await other.get('/api/medications').expect(200);
    expect(list.body).toEqual([]);
  });

  it('deletes a medication together with its schedules, doses and refills', async () => {
    const { medicationId, scheduleId } = await createMedication(user, { name: 'Temporary' });
    await user
      .post('/api/doses/slot', { scheduleId, scheduledFor: midnightToday(), action: 'take' })
      .expect(200);
    await user.post(`/api/medications/${medicationId}/refills`, { quantity: 10 }).expect(201);
    await user.del(`/api/medications/${medicationId}`).expect(204);
    await user.get(`/api/medications/${medicationId}`).expect(404);
    expect(
      await sql('SELECT id FROM dose_logs WHERE medication_id = $1', [medicationId]),
    ).toHaveLength(0);
    expect(
      await sql('SELECT id FROM schedules WHERE medication_id = $1', [medicationId]),
    ).toHaveLength(0);
  });
});
