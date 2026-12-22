import '../src/config/load-env.js';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { type AppConfig, loadConfig } from '../src/config/config.js';
import { addDays, todayIn } from '../src/domain/dates.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL!;

export async function createTestApp(
  overrides: Partial<AppConfig> = {},
): Promise<INestApplication<App>> {
  const config = loadConfig({
    databaseUrl: TEST_DATABASE_URL,
    bcryptRounds: 4,
    authRateLimit: 10_000,
    corsOrigins: [],
    ...overrides,
  });
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config)],
  }).compile();
  const app = configureApp(
    moduleRef.createNestApplication<INestApplication<App>>({ logger: false }),
    config,
  );
  await app.init();
  return app;
}

/** Empties every table except the migrations ledger. */
export async function resetDatabase(): Promise<void> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      'TRUNCATE users, sessions, medications, schedules, dose_logs, refills RESTART IDENTITY CASCADE',
    );
  } finally {
    await client.end();
  }
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
) {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
}

let counter = 0;

export interface TestUser {
  token: string;
  id: string;
  email: string;
  timezone: string;
  /** Authorised request helpers (Bearer token). */
  get: (url: string) => request.Test;
  post: (url: string, body?: object) => request.Test;
  patch: (url: string, body?: object) => request.Test;
  del: (url: string) => request.Test;
}

export async function signUp(app: INestApplication<App>, timezone = 'UTC'): Promise<TestUser> {
  counter += 1;
  const email = `user${counter}-${Date.now()}@example.com`;
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, password: 'correct horse', displayName: `User ${counter}`, timezone })
    .expect(201);
  const token: string = res.body.token;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const server = app.getHttpServer();
  return {
    token,
    id: res.body.user.id,
    email,
    timezone,
    get: (url) => auth(request(server).get(url)),
    post: (url, body = {}) => auth(request(server).post(url)).send(body),
    patch: (url, body = {}) => auth(request(server).patch(url)).send(body),
    del: (url) => auth(request(server).delete(url)),
  };
}

export const today = (zone = 'UTC') => todayIn(zone);
export const tomorrow = (zone = 'UTC') => addDays(todayIn(zone), 1);
export const daysAgo = (n: number, zone = 'UTC') => addDays(todayIn(zone), -n);

/** Creates a medication with one schedule and returns both ids. */
export async function createMedication(
  user: TestUser,
  overrides: Record<string, unknown> = {},
  schedule: Record<string, unknown> | null = {
    kind: 'DAILY',
    times: ['00:00'],
    doseAmount: 1,
    startDate: daysAgo(10),
  },
) {
  const res = await user
    .post('/api/medications', {
      name: `Med ${Math.random().toString(36).slice(2, 8)}`,
      stockQuantity: 10,
      ...overrides,
      ...(schedule ? { schedule } : {}),
    })
    .expect(201);
  return {
    medication: res.body,
    medicationId: res.body.id as string,
    scheduleId: res.body.schedules[0]?.id as string,
  };
}

/** Today's 00:00 slot in UTC: always in the past (or now), so it can be logged. */
export const midnightToday = () => `${today()}T00:00:00.000Z`;
