/** Rebuilds the test database from the migrations once per test run. */
import '../src/config/load-env.js';
import { migrate } from '../src/database/migrate.js';

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see apps/api/.env.example).');
  await migrate({ databaseUrl: url, reset: true, log: () => undefined });
}
