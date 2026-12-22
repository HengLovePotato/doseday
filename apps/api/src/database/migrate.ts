/**
 * Applies the SQL migrations in prisma/migrations in name order, each inside its own transaction.
 *
 * Progress is stored in Prisma's `_prisma_migrations` table using the same columns and SHA-256
 * checksum that Prisma uses, so this runner and `prisma migrate deploy` are interchangeable on one
 * database. Shipping a small runner keeps Prisma's native schema engine out of the production image
 * and out of restricted build networks (docs/adr/0002).
 *
 *   tsx src/database/migrate.ts           apply pending migrations to DATABASE_URL
 *   tsx src/database/migrate.ts --reset   drop the public schema first (development and tests only)
 */
import '../config/load-env.js';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
/** prisma/migrations, found from src/database (tsx) or dist/database (compiled). */
export const MIGRATIONS_DIR = [
  path.resolve(here, '../../prisma/migrations'),
  path.resolve(process.cwd(), 'prisma/migrations'),
].find((dir) => existsSync(dir))!;

const ADVISORY_LOCK_KEY = 72_412; // any constant; serialises concurrent migrators

export interface MigrateOptions {
  databaseUrl: string;
  reset?: boolean;
  log?: (message: string) => void;
}

export async function migrate({ databaseUrl, reset = false, log = console.info }: MigrateOptions) {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
    if (reset) {
      log('Resetting the public schema…');
      await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    }
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id"                  VARCHAR(36) PRIMARY KEY NOT NULL,
        "checksum"            VARCHAR(64) NOT NULL,
        "finished_at"         TIMESTAMPTZ,
        "migration_name"      VARCHAR(255) NOT NULL,
        "logs"                TEXT,
        "rolled_back_at"      TIMESTAMPTZ,
        "started_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0
      )`);

    const { rows } = await client.query<{ migration_name: string; checksum: string }>(
      `SELECT migration_name, checksum FROM "_prisma_migrations"
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
    );
    const applied = new Map(rows.map((row) => [row.migration_name, row.checksum]));

    const names = (await readdir(MIGRATIONS_DIR, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    let count = 0;
    for (const name of names) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = applied.get(name);
      if (previous) {
        if (previous !== checksum) {
          throw new Error(
            `Migration ${name} changed after it was applied (checksum mismatch). ` +
              'Add a new migration instead of editing an applied one.',
          );
        }
        continue;
      }
      const id = randomUUID();
      await client.query('BEGIN');
      try {
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, migration_name) VALUES ($1, $2, $3)`,
          [id, checksum, name],
        );
        await client.query(sql);
        await client.query(
          `UPDATE "_prisma_migrations" SET finished_at = now(), applied_steps_count = 1 WHERE id = $1`,
          [id],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${name} failed: ${(error as Error).message}`, { cause: error });
      }
      log(`Applied ${name}`);
      count += 1;
    }
    log(count === 0 ? 'Database is up to date.' : `Applied ${count} migration(s).`);
    return count;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]).catch(() => undefined);
    await client.end();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env first.');
    process.exit(1);
  }
  migrate({ databaseUrl, reset: process.argv.includes('--reset') }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
