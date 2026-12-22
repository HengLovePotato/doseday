import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, resetDatabase, signUp, sql } from './helpers.js';

let app: INestApplication<App>;

beforeAll(async () => {
  await resetDatabase();
  app = await createTestApp();
});
afterAll(() => app.close());

describe('auth', () => {
  it('registers, sets an httpOnly session cookie and stores only a token hash', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: '  Nora@Example.com ',
        password: 'long enough',
        displayName: ' Nora ',
        timezone: 'Asia/Kuala_Lumpur',
      })
      .expect(201);
    expect(res.body.user).toMatchObject({
      email: 'nora@example.com',
      displayName: 'Nora',
      timezone: 'Asia/Kuala_Lumpur',
      graceMinutes: 60,
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/doseday_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const rows = await sql<{ token_hash: string }>('SELECT token_hash FROM sessions');
    expect(rows.some((r) => r.token_hash === res.body.token)).toBe(false);
    expect(rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a duplicate email regardless of case', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'NORA@example.com', password: 'long enough', displayName: 'Other' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns 422 with field messages for invalid input and unknown fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'nope', password: 'short', displayName: '', isAdmin: true })
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const fields = res.body.error.details.fields.map((f: { field: string }) => f.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password', 'displayName', 'isAdmin']));
  });

  it('rejects unknown time zones', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'tz@example.com',
        password: 'long enough',
        displayName: 'Tz',
        timezone: 'Mars/Base',
      })
      .expect(422);
    expect(res.body.error.message).toMatch(/time zone/);
  });

  it('logs in with the cookie and returns the same generic error for bad email or password', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/login')
      .send({ email: 'nora@example.com', password: 'long enough' })
      .expect(200);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.email).toBe('nora@example.com');

    const wrongPassword = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nora@example.com', password: 'wrong' })
      .expect(401);
    const unknownEmail = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: 'wrong' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('requires a session on protected routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/medications').expect(401);
    expect(res.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
    });
    await request(app.getHttpServer())
      .get('/api/today')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401);
  });

  it('accepts a Bearer token and ends the session on logout', async () => {
    const user = await signUp(app);
    await user.get('/api/auth/me').expect(200);
    await user.post('/api/auth/logout').expect(204);
    await user.get('/api/auth/me').expect(401);
  });

  it('treats expired sessions as signed out and removes them', async () => {
    const user = await signUp(app);
    await sql(`UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE user_id = $1`, [
      user.id,
    ]);
    await user.get('/api/auth/me').expect(401);
    expect(await sql('SELECT id FROM sessions WHERE user_id = $1', [user.id])).toHaveLength(0);
  });

  it('updates the profile and validates the grace window', async () => {
    const user = await signUp(app);
    const res = await user
      .patch('/api/auth/me', {
        timezone: 'Europe/London',
        graceMinutes: 90,
        displayName: 'Renamed',
      })
      .expect(200);
    expect(res.body).toMatchObject({
      timezone: 'Europe/London',
      graceMinutes: 90,
      displayName: 'Renamed',
    });
    await user.patch('/api/auth/me', { graceMinutes: 1000 }).expect(422);
    await user.patch('/api/auth/me', { email: 'x@example.com' }).expect(422);
  });

  it('reports the session without failing when signed out', async () => {
    await request(app.getHttpServer()).get('/api/auth/session').expect(200, { user: null });
    const user = await signUp(app);
    const res = await user.get('/api/auth/session').expect(200);
    expect(res.body.user.email).toBe(user.email);
  });

  it('serves the health check without a session', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok', database: 'ok' });
  });
});

describe('auth rate limit', () => {
  it('returns 429 after too many login attempts from one client', async () => {
    const limited = await createTestApp({ authRateLimit: 3 });
    try {
      const attempt = () =>
        request(limited.getHttpServer())
          .post('/api/auth/login')
          .send({ email: 'x@example.com', password: 'nope' });
      for (let i = 0; i < 3; i += 1) await attempt().expect(401);
      const res = await attempt().expect(429);
      expect(res.body.error.code).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });
});
