# Database

Doseday uses PostgreSQL 16. [`prisma/schema.prisma`](../apps/api/prisma/schema.prisma) types the
Prisma Client; the hand-written SQL in
[`prisma/migrations`](../apps/api/prisma/migrations) builds the database and adds rules Prisma's
schema language can't express ([ADR 0004](adr/0004-prisma-with-hand-written-sql-migrations.md)).
`test/schema.int.test.ts` fails if the two disagree on tables, columns, types, nullability or enum
values.

## Entity-relationship diagram

```mermaid
erDiagram
    users ||--o{ sessions : "signs in with"
    users ||--o{ medications : owns
    users ||--o{ dose_logs : records
    medications ||--o{ schedules : "is taken on"
    medications ||--o{ dose_logs : "has doses"
    medications ||--o{ refills : "is restocked by"
    schedules |o--o{ dose_logs : "slot answered by"

    users {
        uuid id PK
        text email UK "lower-case"
        text password_hash "bcrypt"
        text display_name
        text timezone "IANA zone"
        int grace_minutes "0-720"
        timestamptz created_at
        timestamptz updated_at
    }
    sessions {
        uuid id PK
        uuid user_id FK
        text token_hash UK "SHA-256 of token"
        timestamptz expires_at
        timestamptz last_used_at
    }
    medications {
        uuid id PK
        uuid user_id FK
        text name "unique per user, any case"
        text strength
        medication_form form
        text unit
        decimal stock_quantity ">= 0"
        int refill_lead_days "0-90"
        text colour "#rrggbb"
        timestamptz archived_at "null = active"
    }
    schedules {
        uuid id PK
        uuid medication_id FK
        schedule_kind kind "DAILY WEEKLY INTERVAL AS_NEEDED"
        text_array times "HH:MM"
        int_array days_of_week "1-7"
        int interval_days "2-365"
        decimal dose_amount "> 0"
        date start_date
        date end_date "null = ongoing"
        int max_per_day "AS_NEEDED"
        decimal min_hours_between "AS_NEEDED"
    }
    dose_logs {
        uuid id PK
        uuid user_id FK
        uuid medication_id FK
        uuid schedule_id FK
        timestamptz scheduled_for "null = as needed"
        dose_status status "TAKEN SKIPPED"
        timestamptz taken_at
        decimal amount
        decimal stock_deducted "for exact undo"
        text note
    }
    refills {
        uuid id PK
        uuid medication_id FK
        decimal quantity "> 0"
        date refilled_on
        text note
    }
```

Source: [`diagrams/erd.mmd`](diagrams/erd.mmd) · [SVG](diagrams/erd.svg)

## Tables

### `users`

| Column                     | Type           | Notes                                                   |
| -------------------------- | -------------- | ------------------------------------------------------- |
| `id`                       | uuid PK        |                                                         |
| `email`                    | text, unique   | Stored lower-case (`users_email_lowercase` CHECK).      |
| `password_hash`            | text           | bcrypt.                                                 |
| `display_name`             | text           | 1–60 characters.                                        |
| `timezone`                 | text           | IANA zone, validated by the API; defines "today".       |
| `grace_minutes`            | int            | 0–720, default 60. On-time window and missed threshold. |
| `created_at`, `updated_at` | timestamptz(3) |                                                         |

### `sessions`

| Column         | Type           | Notes                                                  |
| -------------- | -------------- | ------------------------------------------------------ |
| `id`           | uuid PK        |                                                        |
| `user_id`      | uuid FK        | → `users`, cascade delete.                             |
| `token_hash`   | text, unique   | SHA-256 hex of the opaque token; the token isn't kept. |
| `expires_at`   | timestamptz(3) | `SESSION_TTL_DAYS` after sign-in.                      |
| `last_used_at` | timestamptz(3) | Touched at most hourly.                                |

### `medications`

| Column             | Type                   | Notes                                                                            |
| ------------------ | ---------------------- | -------------------------------------------------------------------------------- |
| `id`               | uuid PK                |                                                                                  |
| `user_id`          | uuid FK                | → `users`, cascade delete.                                                       |
| `name`             | text                   | 1–80 characters after trimming; unique per user, any case.                       |
| `strength`         | text, null             | Free text such as `500 mg`.                                                      |
| `form`             | enum `medication_form` | TABLET, CAPSULE, LIQUID, INJECTION, INHALER, DROPS, CREAM, PATCH, POWDER, OTHER. |
| `unit`             | text                   | What one unit of stock is called (`tablet`, `ml`, `puff`).                       |
| `stock_quantity`   | decimal(10,2)          | ≥ 0. Taking doses subtracts, refills add.                                        |
| `refill_lead_days` | int                    | 0–90. Days before run-out to reorder.                                            |
| `colour`           | text                   | `#rrggbb`, lower-case.                                                           |
| `notes`            | text, null             |                                                                                  |
| `archived_at`      | timestamptz(3), null   | Archived medications leave Today, forecasts and adherence.                       |

### `schedules`

| Column              | Type                 | Notes                                                 |
| ------------------- | -------------------- | ----------------------------------------------------- |
| `id`                | uuid PK              |                                                       |
| `medication_id`     | uuid FK              | → `medications`, cascade delete.                      |
| `kind`              | enum `schedule_kind` | DAILY, WEEKLY, INTERVAL, AS_NEEDED.                   |
| `times`             | text[]               | Local `HH:MM`, at most 12; empty for AS_NEEDED.       |
| `days_of_week`      | int[]                | ISO 1 (Mon) – 7 (Sun); only for WEEKLY.               |
| `interval_days`     | int, null            | 2–365; only for INTERVAL (counted from `start_date`). |
| `dose_amount`       | decimal(8,2)         | > 0 units per dose.                                   |
| `start_date`        | date                 |                                                       |
| `end_date`          | date, null           | Inclusive; ≥ `start_date`; null means ongoing.        |
| `max_per_day`       | int, null            | 1–24; only for AS_NEEDED (rolling 24 hours).          |
| `min_hours_between` | decimal(4,1), null   | 0–72; only for AS_NEEDED.                             |
| `instructions`      | text, null           | e.g. "With food".                                     |

### `dose_logs`

A row exists only when something was logged. Scheduled slots without a row are derived as
upcoming, due or missed.

| Column           | Type                 | Notes                                                         |
| ---------------- | -------------------- | ------------------------------------------------------------- |
| `id`             | uuid PK              |                                                               |
| `user_id`        | uuid FK              | → `users`, cascade delete. Denormalised for per-user queries. |
| `medication_id`  | uuid FK              | → `medications`, cascade delete.                              |
| `schedule_id`    | uuid FK, null        | → `schedules`, `NO ACTION` (see below).                       |
| `scheduled_for`  | timestamptz(3), null | The slot's UTC instant. Null for as-needed doses.             |
| `status`         | enum `dose_status`   | TAKEN or SKIPPED.                                             |
| `taken_at`       | timestamptz(3), null | Set exactly when TAKEN.                                       |
| `amount`         | decimal(8,2)         | > 0.                                                          |
| `stock_deducted` | decimal(8,2)         | 0 ≤ value ≤ amount; what undo gives back.                     |
| `note`           | text, null           |                                                               |

### `refills`

| Column          | Type          | Notes                          |
| --------------- | ------------- | ------------------------------ |
| `id`            | uuid PK       |                                |
| `medication_id` | uuid FK       | → `medications`, cascade.      |
| `quantity`      | decimal(10,2) | > 0, added to stock.           |
| `refilled_on`   | date          | Not in the future (API check). |
| `note`          | text, null    |                                |

## Constraints that back up business rules

| Constraint                                   | Rule                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schedules_kind_fields`                      | Each kind carries exactly its own fields: times for timed kinds, weekdays only for WEEKLY, interval only for INTERVAL, limits only for AS_NEEDED. |
| `schedules_times_format`                     | Every time matches `HH:MM` (24-hour).                                                                                                             |
| `schedules_days_of_week_range`               | `days_of_week <@ {1..7}`.                                                                                                                         |
| `schedules_end_after_start`                  | `end_date IS NULL OR end_date >= start_date`.                                                                                                     |
| `medications_stock_non_negative`             | Stock never goes below zero.                                                                                                                      |
| `medications_user_id_lower_name_key` (index) | Unique `(user_id, lower(name))`.                                                                                                                  |
| `dose_logs_schedule_id_scheduled_for_key`    | One log per scheduled slot.                                                                                                                       |
| `dose_logs_slot_needs_schedule`              | A slot instant needs a schedule.                                                                                                                  |
| `dose_logs_skip_needs_slot`                  | Only scheduled doses can be skipped.                                                                                                              |
| `dose_logs_taken_has_time`                   | `taken_at` is set if and only if TAKEN.                                                                                                           |
| `dose_logs_skipped_deducts_nothing`          | Skipped doses never move stock.                                                                                                                   |
| `dose_logs_stock_deducted_range`             | `0 <= stock_deducted <= amount`.                                                                                                                  |
| `dose_logs_schedule_id_fkey` `NO ACTION`     | A schedule with history can't be deleted on its own, but deleting the medication cascades through both tables in one statement.                   |

## Indexes

| Index                                     | Serves                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `sessions_token_hash_key`                 | Session lookup on every request.                                            |
| `medications_user_id_archived_at_idx`     | Active medications for a user.                                              |
| `schedules_medication_id_idx`             | Schedules of a medication.                                                  |
| `dose_logs_user_id_scheduled_for_idx`     | Today view, adherence windows.                                              |
| `dose_logs_user_id_taken_at_idx`          | History.                                                                    |
| `dose_logs_medication_id_taken_at_idx`    | Per-medication history.                                                     |
| `dose_logs_as_needed_taken_idx` (partial) | As-needed limit checks: `WHERE scheduled_for IS NULL AND status = 'TAKEN'`. |
| `refills_medication_id_refilled_on_idx`   | Refill history.                                                             |

## Migrations

- Migrations live in `apps/api/prisma/migrations/<timestamp>_<name>/migration.sql` (Prisma's folder
  format) and are written by hand.
- `npm run db:migrate` runs [`src/database/migrate.ts`](../apps/api/src/database/migrate.ts): it takes
  an advisory lock, applies pending folders in name order, each in its own transaction, and records
  them in `_prisma_migrations` with Prisma's SHA-256 checksum. Editing an applied migration is
  refused. `prisma migrate deploy` can be used on the same database instead.
- `npm run db:reset` drops and recreates the `public` schema (development only).
- The Docker entrypoint runs the compiled runner before starting the API.

To change the schema: edit `schema.prisma`, add a new migration folder with the SQL, run
`npm run db:generate` and `npm run db:migrate`, then `npm test` (the drift test checks both agree).

## Seed data

`npm run db:seed` replaces two demo accounts (password `doseday-demo`) with about six weeks of
deterministic history relative to today: `aisha@doseday.app` (five active medications covering all
four schedule kinds, plus an archived antibiotic course) and `sam@doseday.app` (two medications).
