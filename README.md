<div align="center">

<img src="apps/web/public/favicon.svg" alt="" width="72" height="72" />

# Doseday

**A medication and supplement schedule that keeps count: tick off each dose, see your adherence,
stay inside as-needed limits and know when to reorder.**

[![CI](https://github.com/HengLovePotato/doseday/actions/workflows/ci.yml/badge.svg)](https://github.com/HengLovePotato/doseday/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)

</div>

![Doseday's Today screen: a progress ring, a refill alert, doses grouped by morning, evening and night with Take and Skip buttons, and an as-needed paracetamol card](docs/screenshots/today.png)

> Doseday is a personal tracker, not a medical device, and it gives no medical advice. Follow the
> instructions from your prescriber or pharmacist.

## Why

Keeping to a medication routine is fiddly once there is more than one thing to take: twice-daily
tablets, a weekly supplement, an every-other-day iron tablet, a painkiller "no more than four times
in 24 hours". Paper charts and phone alarms don't tell you whether you already took the evening dose,
how many you've missed this month, or that the statin runs out next Tuesday.

Doseday turns schedules into a daily checklist in your own time zone, records what you actually took,
enforces the limits on as-needed medicines and works out from real stock when each medicine runs out
and when to reorder.

## Features

- **Four kinds of schedule**: every day at set times, chosen weekdays, every _n_ days, or as needed
  with a 24-hour maximum and a minimum gap. Fixed courses end on an end date.
- **Today timeline** grouped into morning, afternoon, evening and night, with **Take / Skip / Undo**.
  Doses move from upcoming to **due** an hour before, and to **missed** when your on-time window
  passes; late doses are marked **taken late**. Browse previous days and back-fill up to 30 days.
- **As-needed safety limits** enforced by the API: a rolling 24-hour maximum and minimum hours between
  doses, with the exact time the next dose is allowed. Back-dated entries are checked against later
  doses too.
- **Stock that stays right**: taking a dose subtracts it, undo puts back exactly what was taken,
  refills add to it and you can correct the count. Stock never goes negative.
- **Refill forecast**: a day-by-day simulation of your schedules (and recent as-needed use) gives a
  run-out date and a refill-by date using each medicine's lead time, with alerts on Today.
- **Adherence and streaks**: 7/30/90-day adherence and on-time rates, a calendar of complete, partial
  and missed days, per-medication breakdowns and current/best streaks.
- **History that stays honest**: once doses are logged, a schedule's timing can't be rewritten;
  changes start tomorrow and the old timing ends today.
- **Time-zone aware** throughout, including daylight-saving changes.
- Archive medications you've stopped, keeping their history.
- Accounts with hashed, revocable sessions; every record is private to its owner.
- Responsive: bottom tab bar on phones.

## Screenshots

| Medications                                                                                                                                 | Medication detail                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Medication cards with schedule summaries, stock left and refill status badges](docs/screenshots/medications.png)                          | ![Atorvastatin detail page with stock, refill-by date, 30-day adherence, schedule and refill history](docs/screenshots/medication-detail.png) |
| **History**                                                                                                                                 | **Refills**                                                                                                                                   |
| ![History page with adherence, on-time rate, streaks, a coloured day-by-day calendar and per-medication bars](docs/screenshots/history.png) | ![Refill forecast table sorted by urgency with refill-by and run-out dates](docs/screenshots/refills.png)                                     |
| **Add medication**                                                                                                                          | **Phone**                                                                                                                                     |
| ![Add medication form with schedule options: every day, some weekdays, every few days, as needed](docs/screenshots/new-medication.png)      | <img src="docs/screenshots/mobile-today.png" alt="Today screen on a phone with a bottom tab bar" width="300" />                               |

## Tech stack

| Layer    | Technology                                                                                   |
| -------- | -------------------------------------------------------------------------------------------- |
| Frontend | React 19, React Router 8, TanStack Query 5, Tailwind CSS 4, Vite 8                           |
| Backend  | NestJS 12 (Express), class-validator, @nestjs/swagger, @nestjs/throttler, helmet, Luxon      |
| Database | PostgreSQL 16, Prisma 7 Client with the `pg` driver adapter, hand-written SQL migrations     |
| Auth     | Opaque session tokens (SHA-256 hashed), httpOnly cookie or Bearer, bcrypt passwords          |
| Testing  | Vitest (API unit + integration with Supertest, web with Testing Library + jsdom), Playwright |
| Tooling  | TypeScript 6, ESLint 10 + typescript-eslint, Prettier, GitHub Actions, Dependabot            |
| Runtime  | Node 22, Docker (nginx for the web app), docker compose                                      |

## Architecture

A React single-page app talks to a NestJS REST API on the same origin; the API keeps all business
rules in a framework-free domain layer and stores data in PostgreSQL through Prisma.

```mermaid
flowchart LR
    person["Person<br/>(browser or phone)"]
    subgraph doseday["Doseday"]
        web["Web app<br/>React 19 + Vite<br/>served by nginx"]
        api["API<br/>NestJS 12<br/>auth · validation · domain rules"]
        db[("PostgreSQL 16")]
    end
    person -- HTTPS --> web
    web -- "/api JSON<br/>httpOnly session cookie" --> api
    api -- "Prisma 7<br/>pg adapter" --> db
```

Expected doses aren't stored: they're derived from schedules, the clock and what you logged, which
keeps time zones, grace windows and history consistent. Read [ARCHITECTURE.md](docs/ARCHITECTURE.md)
for C4 diagrams, flows and trade-offs, and the [ADRs](docs/adr/README.md) for the decisions.

## Quick start

### With Docker (one command)

```bash
git clone https://github.com/HengLovePotato/doseday.git
cd doseday
docker compose up --build
```

Open <http://localhost:8080>. The API applies migrations and seeds the demo accounts on start
(set `SEED_DEMO=false` to keep your own data; see [`.env.example`](.env.example)).

### Locally

Requires Node 22.12+ and PostgreSQL 16.

```bash
npm install                                # installs both apps and generates the Prisma Client
cp apps/api/.env.example apps/api/.env     # edit DATABASE_URL if your Postgres differs
createdb doseday && createdb doseday_test  # or CREATE DATABASE in psql (user/password in .env)
npm run db:migrate
npm run db:seed
npm run dev                                # API on :3000, web on http://localhost:5173
```

API docs (Swagger UI) are at <http://localhost:3000/api/docs>. If `npm install` can't reach
`binaries.prisma.sh`, see [HOW-TO](docs/HOW-TO.md#run-doseday-locally-without-docker).

## Demo accounts

| Email               | Password       | What's there                                                                                                                                                                                             |
| ------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aisha@doseday.app` | `doseday-demo` | Asia/Kuala_Lumpur. Metformin twice daily, atorvastatin nightly (running low), vitamin D on Mon/Thu, iron every 2 days, paracetamol as needed, an archived antibiotic course; about six weeks of history. |
| `sam@doseday.app`   | `doseday-demo` | Europe/London. Levothyroxine daily and a salbutamol inhaler as needed.                                                                                                                                   |

The seed replaces only these two accounts and dates everything relative to today.

## Configuration

API settings (`apps/api/.env`, see [`apps/api/.env.example`](apps/api/.env.example)):

| Variable            | Default      | Description                                                                         |
| ------------------- | ------------ | ----------------------------------------------------------------------------------- |
| `DATABASE_URL`      | — (required) | PostgreSQL connection string.                                                       |
| `TEST_DATABASE_URL` | —            | Database for integration tests; wiped on every run.                                 |
| `PORT`              | `3000`       | API port.                                                                           |
| `CORS_ORIGINS`      | empty        | Comma-separated origins allowed to call the API directly (not needed when proxied). |
| `COOKIE_SECURE`     | `false`      | `true` behind HTTPS to mark the session cookie `Secure`.                            |
| `SESSION_TTL_DAYS`  | `30`         | Session lifetime.                                                                   |
| `BCRYPT_ROUNDS`     | `12`         | Password hashing cost (4–15).                                                       |
| `AUTH_RATE_LIMIT`   | `10`         | Login/register requests per minute per IP.                                          |
| `SEED_DEMO`         | —            | Docker only: `true` reseeds the demo accounts at start.                             |

Web (`apps/web/.env.local`, see [`apps/web/.env.example`](apps/web/.env.example)): `API_URL`
(default `http://localhost:3000`) is where the Vite dev/preview server proxies `/api`.
Docker compose (`.env`, see [`.env.example`](.env.example)): `SEED_DEMO`, `WEB_PORT`.

## Scripts

Run from the repository root:

| Script                                                        | What it does                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `npm run dev`                                                 | API (watch mode) and web dev server together.                          |
| `npm run build`                                               | Build the API (`nest build`) and the web app (typecheck + Vite).       |
| `npm test`                                                    | API unit + integration tests and web component tests.                  |
| `npm run test:e2e`                                            | Playwright journeys on desktop and mobile (needs a built, seeded app). |
| `npm run lint` / `npm run format` / `npm run format:check`    | ESLint and Prettier.                                                   |
| `npm run typecheck`                                           | TypeScript in both apps.                                               |
| `npm run db:migrate` / `npm run db:reset` / `npm run db:seed` | Apply migrations, reset the schema (dev), seed demo data.              |
| `npm run openapi:export`                                      | Write `docs/openapi.yaml` from the code.                               |

## Project structure

```
doseday/
├── apps/
│   ├── api/                       NestJS API
│   │   ├── prisma/                schema.prisma + hand-written SQL migrations
│   │   ├── src/
│   │   │   ├── domain/            pure rules: schedules, dose states, limits, adherence, refills (+ unit tests)
│   │   │   ├── auth/ medications/ schedules/ doses/ refills/ insights/ health/
│   │   │   ├── common/            error envelope, validation pipe, current-user decorator, mappers
│   │   │   ├── database/          migration runner, seed
│   │   │   └── main.ts, app.module.ts, app.setup.ts, openapi-export.ts
│   │   ├── test/                  integration tests (PostgreSQL), schema drift test
│   │   └── Dockerfile
│   └── web/                       React SPA
│       ├── src/{api,components,lib,pages}
│       ├── nginx.conf
│       └── Dockerfile
├── e2e/                           Playwright journeys
├── docs/                          architecture, API, database, ADRs, diagrams, screenshots
├── docker-compose.yml
└── .github/                       CI, Dependabot, issue and PR templates
```

## Testing

| Suite                                      | Where                           | What it covers                                                                                                                                                                            |
| ------------------------------------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain unit tests (52)                     | `apps/api/src/domain/*.spec.ts` | Schedule expansion incl. DST, dose state machine, back-fill window, as-needed limits incl. back-dating, adherence and streaks, refill simulation.                                         |
| API integration tests (53)                 | `apps/api/test/*.int.test.ts`   | Every endpoint against a real PostgreSQL: auth and sessions, validation, ownership (404s), stock arithmetic, schedule history rules, time zones, rate limiting, and a schema drift check. |
| Web tests (29)                             | `apps/web/src/**/*.test.ts(x)`  | Formatting helpers, schedule form rules, dose cards, medication and schedule forms, Today/Login/Refills pages with a mocked API.                                                          |
| End-to-end (2 journeys × desktop + mobile) | `e2e/`                          | The seeded demo tour and a new user's full first session; fails on any browser console error.                                                                                             |

CI runs lint, formatting, typecheck, the OpenAPI drift check, migrations, all tests, the build,
Playwright and both Docker image builds. The Docker images couldn't be built in the sandbox this
project was created in (no access to Docker Hub there); everything else above was run there.

## Deployment

Build the two images (`apps/api/Dockerfile`, `apps/web/Dockerfile`), run them next to PostgreSQL 16
and put a TLS-terminating proxy in front of the web container. The API container migrates on start.
Set `COOKIE_SECURE=true` and `SEED_DEMO=false` in production. Step-by-step:
[HOW-TO → Deploy](docs/HOW-TO.md#deploy).

## Roadmap

- Reminders (web push or email) for due doses.
- Caregiver sharing: invite someone to view or log doses for you.
- Printable adherence report for appointments, CSV export.
- Pause a schedule (holidays, surgery) without ending it.
- Tapering schedules (dose changes on a timetable).
- Installable PWA with offline logging.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions
(Conventional Commits, migrations, tests) and the PR checklist, and follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in
[SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
