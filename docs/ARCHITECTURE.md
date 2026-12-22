# Architecture

This document explains how Doseday is put together and why. It follows the
[C4 model](https://c4model.com/) from the outside in, then covers the frontend, the key flows,
cross-cutting concerns, deployment and known limitations. Decisions with alternatives are recorded
as [ADRs](adr/README.md).

## Goals and constraints

| Goal                                   | What it means in practice                                                                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Correct days in the user's zone**    | "Today", missed doses and streaks follow the user's IANA time zone, including daylight-saving changes. Dose times are wall-clock times in that zone.     |
| **History stays truthful**             | Once a dose is logged against a schedule, its timing can't be rewritten; changes take effect from tomorrow via _replace_.                                |
| **Stock is exact**                     | Taking a dose and undoing it leaves stock exactly where it was, even when stock had run out part-way. Quantities are decimals, calculated in hundredths. |
| **Safety limits are enforced**         | As-needed doses respect a rolling 24-hour maximum and a minimum gap, including back-dated entries.                                                       |
| **One command to run, easy to deploy** | `docker compose up --build` runs everything; the API image carries its own migration runner.                                                             |
| **Business rules are testable alone**  | All scheduling, adherence and forecast logic is pure TypeScript with no framework or database imports.                                                   |

Doseday is a personal tracker. It does not give medical advice, check drug interactions or send
reminders (see [known limitations](#known-limitations)).

## C4 level 1: system context

```mermaid
flowchart TB
    person["<b>Person</b><br/><i>[Person]</i><br/>Takes medicines or supplements<br/>on a schedule; may care for someone"]
    doseday["<b>Doseday</b><br/><i>[Software system]</i><br/>Schedules doses, records what was taken,<br/>reports adherence and forecasts refills"]
    browser["<b>Web browser</b><br/><i>[External]</i><br/>Desktop or phone"]
    pharmacy["<b>Pharmacy / prescriber</b><br/><i>[External, offline]</i><br/>Not integrated: the person reorders<br/>using Doseday's refill-by date"]

    person -- "Uses" --> browser
    browser -- "HTTPS (HTML, JSON API)" --> doseday
    person -. "Reorders from" .-> pharmacy

    classDef personNode fill:#08427b,stroke:#052e56,color:#fff
    classDef systemNode fill:#1168bd,stroke:#0b4884,color:#fff
    classDef externalNode fill:#999,stroke:#6b6b6b,color:#fff
    class person personNode
    class doseday systemNode
    class browser,pharmacy externalNode
```

Source: [`diagrams/c4-context.mmd`](diagrams/c4-context.mmd) · [SVG](diagrams/c4-context.svg)

Doseday has no outside integrations: no pharmacy APIs, no email or push services. The only actor is
the person using it.

## C4 level 2: containers

```mermaid
flowchart TB
    person["<b>Person</b><br/><i>[Person]</i>"]

    subgraph boundary["Doseday (software system)"]
        direction TB
        web["<b>Web app</b><br/><i>[Container: React 19, Vite, TanStack Query,<br/>served by nginx]</i><br/>Screens for Today, medications,<br/>history, refills and settings"]
        api["<b>API</b><br/><i>[Container: NestJS 12, Node 22]</i><br/>REST/JSON under /api, auth, validation,<br/>dose rules, adherence, forecasts"]
        db[("<b>Database</b><br/><i>[Container: PostgreSQL 16]</i><br/>Users, sessions, medications,<br/>schedules, dose logs, refills")]
    end

    person -- "Uses<br/>HTTPS" --> web
    web -- "fetch /api/*<br/>JSON + httpOnly session cookie<br/>(same origin via nginx proxy)" --> api
    api -- "Prisma 7 Client over<br/>node-postgres (pg adapter)" --> db

    classDef personNode fill:#08427b,stroke:#052e56,color:#fff
    classDef containerNode fill:#438dd5,stroke:#2e6295,color:#fff
    classDef dbNode fill:#438dd5,stroke:#2e6295,color:#fff
    class person personNode
    class web,api containerNode
    class db dbNode
    style boundary fill:#f7fbff,stroke:#1168bd,stroke-dasharray: 5 5
```

Source: [`diagrams/c4-container.mmd`](diagrams/c4-container.mmd) · [SVG](diagrams/c4-container.svg)

| Container | Technology                                                                   | Responsibility                                                                                                      |
| --------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Web app   | React 19, React Router 8, TanStack Query 5, Tailwind CSS 4, Vite 8, nginx    | Renders screens, keeps server state cached and refreshed, validates forms before sending.                           |
| API       | NestJS 12 on Node 22, class-validator, Prisma 7 Client with the `pg` adapter | Authentication, authorisation (every query is scoped to the user), validation, business rules, OpenAPI document.    |
| Database  | PostgreSQL 16                                                                | Durable state, plus CHECK constraints and indexes that back up the business rules (see [DATABASE.md](DATABASE.md)). |

The web app always calls the API on the **same origin** (`/api/*`): Vite proxies it in development
and nginx in Docker. That keeps the session cookie `SameSite=Lax` and removes the need for CORS in
normal use ([ADR 0003](adr/0003-opaque-session-cookie.md)).

## C4 level 3: API components

```mermaid
flowchart LR
    web["Web app"]

    subgraph api["API container (NestJS 12)"]
        direction LR
        guard["<b>AuthGuard</b> (global)<br/>cookie or Bearer token<br/>→ session → user"]
        authC["AuthController"] --> authS["AuthService"]
        medC["MedicationsController"] --> medS["MedicationsService"]
        schC["SchedulesController"] --> schS["SchedulesService"]
        doseC["DosesController<br/>(Today, slots, as-needed)"] --> doseS["DosesService"]
        refC["RefillsController"] --> refS["RefillsService<br/>+ ForecastService"]
        insC["InsightsController"] --> insS["InsightsService"]
        domain["<b>Domain (pure TypeScript)</b><br/>schedule expansion<br/>dose state machine<br/>as-needed limits<br/>adherence and streaks<br/>refill forecast<br/>dates in the user's zone"]
        prisma["<b>PrismaService</b><br/>Prisma Client<br/>+ pg adapter"]
        errors["<b>AllExceptionsFilter</b><br/>+ ValidationPipe<br/>error envelope"]
    end

    db[("PostgreSQL")]

    web --> guard
    guard --> authC & medC & schC & doseC & refC & insC
    medS & schS & doseS & refS & insS --> domain
    authS & medS & schS & doseS & refS & insS --> prisma
    prisma --> db
```

Source: [`diagrams/c4-component.mmd`](diagrams/c4-component.mmd) · [SVG](diagrams/c4-component.svg)

The API is layered:

1. **Controllers** (`apps/api/src/*/…controller.ts`) map HTTP to service calls. DTO classes declare
   validation with class-validator and double as the OpenAPI schema (via the Nest Swagger CLI plugin).
2. **Services** load and save data with Prisma, open transactions, lock rows and translate between
   database rows and domain types. Every query includes the current user's id, so another user's
   data returns 404.
3. **Domain** (`apps/api/src/domain`) holds the rules as pure functions, unit-tested without a
   database ([ADR 0002](adr/0002-pure-domain-rules-and-derived-statuses.md)):

| Module           | Rule                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schedule.ts`    | Which dates a DAILY / WEEKLY / INTERVAL schedule falls on, the UTC instant of each local dose time (DST-aware with Luxon), and normalising a schedule to exactly the fields its kind needs. |
| `dose-status.ts` | Slot status from the clock (`upcoming → due → missed`) and the log (`taken`, `taken_late`, `skipped`); the take/skip/undo state machine; the 30-day back-fill window.                       |
| `as-needed.ts`   | Rolling 24-hour maximum and minimum gap, with the earliest next allowed time, including checks against later doses when back-dating.                                                        |
| `adherence.ts`   | Per-day and per-medication tallies (due, taken, on time, skipped, missed, pending), day statuses and streaks.                                                                               |
| `refill.ts`      | Day-by-day stock simulation that finds the run-out date, the refill-by date and an urgency status.                                                                                          |

## Frontend structure

```
apps/web/src
├── api/          client.ts (fetch + ApiError), hooks.ts (TanStack Query), types.ts
├── components/   Layout, SlotCard, AsNeededCard, ScheduleFields/Form, MedicationForm, ui.tsx
├── lib/          format.ts (schedule descriptions, dates in a zone, quantities)
├── pages/        Today, Medications, MedicationDetail, forms, History, Refills, Settings, auth
└── App.tsx       route table with RequireAuth / GuestOnly guards
```

- **Server state lives in TanStack Query.** Every mutation that touches doses, stock or schedules
  invalidates the Today, medication, history and forecast queries, so all screens agree. Today
  refetches every minute because slot statuses move with the clock.
- **The session check is `GET /api/auth/session`**, which returns `{ user: null }` rather than 401,
  so a signed-out visitor never sees a console error.
- **Forms validate twice**: a client-side mirror of the rules gives instant messages
  (`schedule-draft.ts`), and the API's 422 field errors are shown next to fields when they occur.
- **Mobile first**: a bottom tab bar under the `md` breakpoint, a top bar above it.

## Key flows

### Sign in

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant W as Web app
    participant A as API (AuthController / AuthGuard)
    participant D as PostgreSQL

    U->>W: Open Doseday
    W->>A: GET /api/auth/session
    A-->>W: 200 { user: null }
    W-->>U: Sign-in page
    U->>W: Email + password
    W->>A: POST /api/auth/login (rate limited)
    A->>D: SELECT user by lower-case email
    A->>A: bcrypt.compare (dummy hash if unknown email)
    alt wrong email or password
        A-->>W: 401 INVALID_CREDENTIALS
        W-->>U: "Email or password is incorrect."
    else valid
        A->>A: token = 32 random bytes
        A->>D: INSERT session (SHA-256(token), expires_at)
        A-->>W: 200 user + Set-Cookie doseday_session (HttpOnly, SameSite=Lax)
        W-->>U: Today screen
    end
    Note over W,A: Every later request carries the cookie (or Authorization: Bearer token)
    W->>A: GET /api/today
    A->>D: SELECT session by token hash, check expiry
    A-->>W: 200 Today view
    U->>W: Sign out
    W->>A: POST /api/auth/logout
    A->>D: DELETE session
    A-->>W: 204 + cleared cookie
```

Source: [`diagrams/sequence-auth.mmd`](diagrams/sequence-auth.mmd) · [SVG](diagrams/sequence-auth.svg)

### Take a scheduled dose (core flow)

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant W as Web app
    participant C as DosesController
    participant S as DosesService
    participant R as Domain rules
    participant D as PostgreSQL

    U->>W: Tap "Take" on 08:00 Metformin
    W->>C: POST /api/doses/slot { scheduleId, scheduledFor, action: take }
    C->>S: slotAction(user, dto)
    S->>D: BEGIN, load schedule (owned by user, not archived)
    S->>R: findOccurrence(schedule, scheduledFor, user zone)
    alt not a real slot
        S-->>W: 422 NOT_A_SLOT
    end
    S->>R: assertLoggable(slot date) (today back to 30 days)
    S->>D: SELECT medication FOR UPDATE (serialises stock changes)
    S->>D: SELECT existing log for (schedule, slot)
    S->>R: transition(current, take)
    alt already taken / skip after take
        S-->>W: 409 ALREADY_TAKEN / UNDO_FIRST
    end
    S->>D: INSERT or UPDATE dose_log (TAKEN, taken_at, stock_deducted = min(dose, stock))
    S->>D: UPDATE medication stock -= stock_deducted
    S->>D: COMMIT
    S-->>W: 200 slot { status: taken | taken_late }
    W->>W: invalidate Today, medications, history, forecast
    W-->>U: Card shows "Taken", ring and refill alerts update
```

Source: [`diagrams/sequence-take-dose.mmd`](diagrams/sequence-take-dose.mmd) · [SVG](diagrams/sequence-take-dose.svg).
The as-needed flow is in [`diagrams/sequence-as-needed.mmd`](diagrams/sequence-as-needed.mmd) ([SVG](diagrams/sequence-as-needed.svg)).

### Dose state machine

Slots are **not stored** until something is logged. Their status is derived from the schedule, the
clock and the log, so changing the grace window or time zone re-labels history consistently.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Upcoming: slot generated<br/>from schedule
    Upcoming --> Due: 60 min before
    Due --> Missed: grace window ends

    Upcoming --> Taken: take
    Due --> Taken: take
    Missed --> Taken: take (late)
    Upcoming --> Skipped: skip
    Due --> Skipped: skip
    Missed --> Skipped: skip
    Skipped --> Taken: take

    state undone <<choice>>
    Taken --> undone: undo<br/>(stock += deducted)
    Skipped --> undone: undo
    undone --> Upcoming: before window
    undone --> Due: in window
    undone --> Missed: after grace

    note right of Taken
        take deducts min(dose, stock).
        Taken + take = 409 ALREADY_TAKEN,
        Taken + skip = 409 UNDO_FIRST.
        Shown as "taken late" after the
        grace window. Frozen after 30 days.
    end note
```

Source: [`diagrams/state-dose.mmd`](diagrams/state-dose.mmd) · [SVG](diagrams/state-dose.svg)

### Schedule changes

- A schedule with **no logged doses** can be edited or deleted freely.
- Once a dose is logged, the timing fields (kind, times, weekdays, interval, start date) are locked
  (`409 SCHEDULE_HAS_HISTORY`). `POST /schedules/:id/replace` ends the old schedule **today** and
  starts the new one **tomorrow**, so past slots keep the times they were logged against.
- A schedule with history can't be deleted or end before its last logged dose; it can be ended.

## Data flow

Level 0 shows Doseday as one process; level 1 splits it into the five processes that touch the four
data stores.

```mermaid
flowchart LR
    person["Person taking medication"]
    system(("0<br/>Doseday"))
    pharmacy["Pharmacy / prescriber<br/>(outside the system)"]

    person -- "account details, medications,<br/>schedules, take / skip / undo,<br/>as-needed doses, refills" --> system
    system -- "today's doses and statuses,<br/>limit warnings, adherence,<br/>streaks, refill-by dates" --> person
    person -. "reorders using<br/>refill-by date" .-> pharmacy
    pharmacy -. "supplies stock,<br/>logged as a refill" .-> person
```

```mermaid
flowchart TB
    person["Person"]

    p1(("1.0<br/>Authenticate"))
    p2(("2.0<br/>Manage medications<br/>& schedules"))
    p3(("3.0<br/>Log doses"))
    p4(("4.0<br/>Track stock<br/>& refills"))
    p5(("5.0<br/>Compute adherence<br/>& forecasts"))

    d1[("D1 users / sessions")]
    d2[("D2 medications / schedules")]
    d3[("D3 dose_logs")]
    d4[("D4 refills")]

    person -- "email, password" --> p1
    p1 -- "session cookie" --> person
    p1 <--> d1

    person -- "medication, schedule edits" --> p2
    p2 <--> d2
    p2 -- "history check" --> d3

    person -- "take / skip / undo,<br/>as-needed dose" --> p3
    d2 -- "slots, limits" --> p3
    p3 -- "dose log" --> d3
    p3 -- "stock -/+ " --> d2

    person -- "refill, stock count" --> p4
    p4 -- "refill row" --> d4
    p4 -- "stock +/-" --> d2

    d2 -- "schedules, stock" --> p5
    d3 -- "logs" --> p5
    p5 -- "Today view, adherence,<br/>streaks, refill-by dates" --> person
```

Sources: [`dfd-level0.mmd`](diagrams/dfd-level0.mmd) ([SVG](diagrams/dfd-level0.svg)),
[`dfd-level1.mmd`](diagrams/dfd-level1.mmd) ([SVG](diagrams/dfd-level1.svg))

## Cross-cutting concerns

| Concern          | Approach                                                                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication   | Opaque 256-bit session tokens, stored as SHA-256 hashes, sent as an `HttpOnly; SameSite=Lax` cookie (or `Authorization: Bearer`). Logout deletes the row. See [ADR 0003](adr/0003-opaque-session-cookie.md).                                        |
| Passwords        | bcrypt (`BCRYPT_ROUNDS`, default 12). Unknown emails are compared against a dummy hash so both failure paths take similar time and return the same message.                                                                                         |
| Authorisation    | A global guard requires a session except on `@Public()` routes; every service query filters by `userId` and returns 404 for others' ids. Malformed UUIDs also return 404.                                                                           |
| Validation       | Strict DTOs (`whitelist` + `forbidNonWhitelisted`), domain checks for cross-field rules, and database CHECK constraints as the last line.                                                                                                           |
| Errors           | One envelope: `{ "error": { "code", "message", "details"? } }`. Business-rule conflicts are 409, bad input 422, unknown or foreign resources 404, missing session 401, rate limit 429.                                                              |
| Concurrency      | Stock changes and as-needed checks run in a transaction after `SELECT … FOR UPDATE` on the medication row, so two quick taps can't double-deduct or slip past a limit. A unique index on `(schedule_id, scheduled_for)` makes a slot loggable once. |
| Time             | Dates are ISO strings in the user's zone; instants are UTC `timestamptz`. Luxon handles DST (a time skipped by spring-forward moves forward by the gap).                                                                                            |
| Security headers | `helmet` on the API; nginx adds CSP, `X-Frame-Options: DENY`, `nosniff` and a referrer policy.                                                                                                                                                      |
| Rate limiting    | `@nestjs/throttler` on register and login (`AUTH_RATE_LIMIT` per minute per IP).                                                                                                                                                                    |
| API docs         | Swagger UI at `/api/docs`, JSON at `/api/docs/openapi.json`, exported to [`openapi.yaml`](openapi.yaml); CI fails if the export is stale.                                                                                                           |
| Testing          | Domain unit tests, API integration tests against a real PostgreSQL (including a schema drift check), React component tests with Testing Library, Playwright journeys on desktop and mobile that fail on any console error.                          |

## Deployment

```mermaid
flowchart LR
    subgraph client["Client device"]
        browser["Browser<br/>(desktop or phone)"]
    end

    subgraph host["Docker host: docker compose"]
        direction LR
        nginx["<b>web</b> · nginx:1.29-alpine<br/>:80 static Vite build<br/>/api reverse proxy<br/>security headers"]
        api["<b>api</b> · node:22-alpine (user node)<br/>entrypoint: migrate →<br/>seed if SEED_DEMO →<br/>node dist/main.js :3000"]
        pg[("<b>db</b> · postgres:16-alpine<br/>:5432, volume db-data")]
    end

    browser -- "HTTP :8080<br/>(HTTPS via a TLS proxy<br/>in production)" --> nginx
    nginx -- "/api/* → api:3000" --> api
    api -- "TCP 5432" --> pg
```

Source: [`diagrams/deployment.mmd`](diagrams/deployment.mmd) · [SVG](diagrams/deployment.svg)

The API container applies pending migrations on start with a small runner that writes Prisma's
`_prisma_migrations` ledger ([ADR 0004](adr/0004-prisma-with-hand-written-sql-migrations.md)), so the
image doesn't need Prisma's schema engine. For production, put a TLS-terminating proxy in front of
`web`, set `COOKIE_SECURE=true`, `SEED_DEMO=false` and a strong database password.

## Known limitations

- **No reminders.** Doseday shows what is due when you open it; it does not send push, email or SMS
  notifications.
- **One person per account.** There is no caregiver sharing or household view yet.
- **No medical knowledge.** No drug database, interaction checks or dose guidance; limits are what
  the user enters.
- **Time-zone changes relabel history.** Slots are derived, so changing the time zone moves past
  slot instants too. Logged doses keep their real instants and may then appear unmatched.
- **Forecast horizon is one year** and as-needed use is averaged over the last 14 days.
- **Docker images were not built in the development sandbox** (no registry access there); they are
  built in CI. Everything else was run and tested locally.
