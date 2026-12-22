---
status: accepted
date: 2026-12-23
---

# Prisma Client with hand-written SQL migrations and a drift test

## Context and problem statement

We want a typed database client and versioned migrations. Several business rules are also worth
enforcing in the database (schedule kinds carry only their own fields, HH:MM times, non-negative
stock, one log per slot, case-insensitive unique names), which Prisma's schema language can't express.
Prisma's migration commands also need a native schema-engine binary that some build networks can't
download.

## Decision drivers

- Type-safe queries and generated types.
- CHECK constraints, expression and partial indexes.
- A production image that can migrate itself without extra binaries.
- No silent drift between the Prisma schema and the real database.

## Considered options

1. Prisma Migrate (`prisma migrate dev/deploy`) with generated SQL.
2. Prisma Client for queries; migrations written by hand in Prisma's folder format and applied by a
   small runner; a test compares both.
3. A query builder (Kysely/Drizzle) instead of Prisma.

## Decision outcome

Chosen option: **2.** `schema.prisma` types the client (Prisma 7, `prisma-client` generator, ESM, pg
driver adapter). SQL migrations are hand-written. `src/database/migrate.ts` applies them in order
under an advisory lock and records them in `_prisma_migrations` with Prisma's checksum, so
`prisma migrate deploy` remains a drop-in alternative. `test/schema.int.test.ts` parses the Prisma
schema and compares tables, columns, types, nullability and enum values with `information_schema`.

### Consequences

- Good: rules live in the database as well as in code; the API image runs migrations with plain
  Node; CI catches any mismatch.
- Bad: schema changes are written twice (Prisma model + SQL). The drift test makes forgetting one
  side fail loudly.
- Bad: `prisma generate` still tries to download the schema engine on install; in restricted
  networks set `PRISMA_SCHEMA_ENGINE_BINARY=/bin/true` (generation doesn't use it).
