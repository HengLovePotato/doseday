import { defineConfig } from 'prisma/config';

// Prisma 7 reads connection settings from here rather than from schema.prisma.
// `prisma generate` never connects, so a placeholder URL is fine when none is set.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: rely on the real environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://doseday:doseday@localhost:5432/doseday',
  },
});
