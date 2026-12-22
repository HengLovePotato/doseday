# How-to guides

## Run Doseday locally without Docker

Prerequisites: Node 22.12+, PostgreSQL 16.

```bash
npm install                                   # also generates the Prisma Client
cp apps/api/.env.example apps/api/.env        # adjust DATABASE_URL if needed
createdb doseday && createdb doseday_test     # or create them in psql
npm run db:migrate && npm run db:seed
npm run dev                                   # API :3000 and web :5173
```

**Restricted networks:** `prisma generate` downloads Prisma's schema-engine binary even though it
doesn't use it. If `binaries.prisma.sh` is blocked, install with
`PRISMA_SCHEMA_ENGINE_BINARY=/bin/true npm install`. Migrations never need it
([ADR 0004](adr/0004-prisma-with-hand-written-sql-migrations.md)).

## Run with Docker

```bash
docker compose up --build          # web on http://localhost:8080
SEED_DEMO=false docker compose up  # keep your data, skip the demo reseed
docker compose down -v             # stop and delete the database volume
```

## Run the tests

```bash
npm test                                         # API unit + integration, web component tests
npm run test:unit --workspace apps/api           # domain rules only, no database
npm run test:integration --workspace apps/api    # needs TEST_DATABASE_URL (wiped each run)
npm run build && npm run db:seed && npm run test:e2e   # Playwright, desktop + mobile
```

The e2e config starts the built API and `vite preview` itself. To use an existing Chrome instead of
Playwright's browser download, set `PW_EXECUTABLE_PATH=/path/to/chrome`.

## Change the database schema

1. Edit `apps/api/prisma/schema.prisma`.
2. Add `apps/api/prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql` with the SQL (never edit an
   applied migration).
3. `npm run db:generate --workspace apps/api && npm run db:migrate`.
4. `npm test`: `schema.int.test.ts` fails if the model and the SQL disagree.

## Update the OpenAPI document

After changing a controller or DTO:

```bash
npm run openapi:export   # writes docs/openapi.yaml
```

CI runs the same command and fails on a diff.

## Deploy

1. Build the images: `docker build -f apps/api/Dockerfile -t doseday-api .` and
   `docker build -f apps/web/Dockerfile -t doseday-web .`.
2. Run PostgreSQL 16 with a strong password and backups.
3. Run the API with `DATABASE_URL`, `COOKIE_SECURE=true`, `SEED_DEMO=false`; it migrates on start.
4. Run the web image where it can reach the API as `api:3000` (or edit `nginx.conf`), behind a
   TLS-terminating proxy.
5. Check `GET /api/health`.
