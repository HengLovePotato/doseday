-- Doseday initial schema.
-- Hand-written to match prisma/schema.prisma, plus CHECK constraints and indexes that Prisma's
-- schema language cannot express. test/schema.int.test.ts fails if the two drift apart.

CREATE TYPE "medication_form" AS ENUM ('TABLET', 'CAPSULE', 'LIQUID', 'INJECTION', 'INHALER', 'DROPS', 'CREAM', 'PATCH', 'POWDER', 'OTHER');
CREATE TYPE "schedule_kind" AS ENUM ('DAILY', 'WEEKLY', 'INTERVAL', 'AS_NEEDED');
CREATE TYPE "dose_status" AS ENUM ('TAKEN', 'SKIPPED');

CREATE TABLE "users" (
    "id"            UUID         NOT NULL,
    "email"         TEXT         NOT NULL,
    "password_hash" TEXT         NOT NULL,
    "display_name"  TEXT         NOT NULL,
    "timezone"      TEXT         NOT NULL DEFAULT 'UTC',
    "grace_minutes" INTEGER      NOT NULL DEFAULT 60,
    "created_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"    TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email")),
    CONSTRAINT "users_display_name_length" CHECK (char_length("display_name") BETWEEN 1 AND 60),
    CONSTRAINT "users_grace_minutes_range" CHECK ("grace_minutes" BETWEEN 0 AND 720)
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "sessions" (
    "id"           UUID         NOT NULL,
    "user_id"      UUID         NOT NULL,
    "token_hash"   TEXT         NOT NULL,
    "expires_at"   TIMESTAMPTZ(3) NOT NULL,
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

CREATE TABLE "medications" (
    "id"               UUID              NOT NULL,
    "user_id"          UUID              NOT NULL,
    "name"             TEXT              NOT NULL,
    "strength"         TEXT,
    "form"             "medication_form" NOT NULL DEFAULT 'TABLET',
    "unit"             TEXT              NOT NULL DEFAULT 'tablet',
    "stock_quantity"   DECIMAL(10,2)     NOT NULL DEFAULT 0,
    "refill_lead_days" INTEGER           NOT NULL DEFAULT 7,
    "colour"           TEXT              NOT NULL DEFAULT '#0f766e',
    "notes"            TEXT,
    "archived_at"      TIMESTAMPTZ(3),
    "created_at"       TIMESTAMPTZ(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMPTZ(3)    NOT NULL,
    CONSTRAINT "medications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "medications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "medications_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 80),
    CONSTRAINT "medications_stock_non_negative" CHECK ("stock_quantity" >= 0),
    CONSTRAINT "medications_refill_lead_days_range" CHECK ("refill_lead_days" BETWEEN 0 AND 90),
    CONSTRAINT "medications_colour_hex" CHECK ("colour" ~ '^#[0-9a-f]{6}$')
);
-- One medication name per user, ignoring case ("Metformin" and "metformin" clash).
CREATE UNIQUE INDEX "medications_user_id_lower_name_key" ON "medications"("user_id", lower("name"));
CREATE INDEX "medications_user_id_archived_at_idx" ON "medications"("user_id", "archived_at");

CREATE TABLE "schedules" (
    "id"                UUID            NOT NULL,
    "medication_id"     UUID            NOT NULL,
    "kind"              "schedule_kind" NOT NULL,
    "times"             TEXT[]          NOT NULL DEFAULT ARRAY[]::TEXT[],
    "days_of_week"      INTEGER[]       NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "interval_days"     INTEGER,
    "dose_amount"       DECIMAL(8,2)    NOT NULL DEFAULT 1,
    "start_date"        DATE            NOT NULL,
    "end_date"          DATE,
    "max_per_day"       INTEGER,
    "min_hours_between" DECIMAL(4,1),
    "instructions"      TEXT,
    "created_at"        TIMESTAMPTZ(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMPTZ(3)  NOT NULL,
    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "schedules_medication_id_fkey" FOREIGN KEY ("medication_id") REFERENCES "medications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "schedules_dose_amount_positive" CHECK ("dose_amount" > 0),
    CONSTRAINT "schedules_end_after_start" CHECK ("end_date" IS NULL OR "end_date" >= "start_date"),
    -- Every time is a 24-hour HH:MM string.
    CONSTRAINT "schedules_times_format" CHECK (array_to_string("times", ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9](,|$))*$'),
    CONSTRAINT "schedules_times_count" CHECK (cardinality("times") <= 12),
    CONSTRAINT "schedules_days_of_week_range" CHECK ("days_of_week" <@ ARRAY[1,2,3,4,5,6,7]),
    -- Each kind carries exactly the fields it needs.
    CONSTRAINT "schedules_kind_fields" CHECK (
      CASE "kind"
        WHEN 'DAILY'     THEN cardinality("times") >= 1 AND cardinality("days_of_week") = 0 AND "interval_days" IS NULL AND "max_per_day" IS NULL AND "min_hours_between" IS NULL
        WHEN 'WEEKLY'    THEN cardinality("times") >= 1 AND cardinality("days_of_week") >= 1 AND "interval_days" IS NULL AND "max_per_day" IS NULL AND "min_hours_between" IS NULL
        WHEN 'INTERVAL'  THEN cardinality("times") >= 1 AND cardinality("days_of_week") = 0 AND "interval_days" BETWEEN 2 AND 365 AND "max_per_day" IS NULL AND "min_hours_between" IS NULL
        WHEN 'AS_NEEDED' THEN cardinality("times") = 0 AND cardinality("days_of_week") = 0 AND "interval_days" IS NULL AND "max_per_day" BETWEEN 1 AND 24 AND "min_hours_between" BETWEEN 0 AND 72
      END
    )
);
CREATE INDEX "schedules_medication_id_idx" ON "schedules"("medication_id");

CREATE TABLE "dose_logs" (
    "id"             UUID          NOT NULL,
    "user_id"        UUID          NOT NULL,
    "medication_id"  UUID          NOT NULL,
    "schedule_id"    UUID,
    "scheduled_for"  TIMESTAMPTZ(3),
    "status"         "dose_status" NOT NULL,
    "taken_at"       TIMESTAMPTZ(3),
    "amount"         DECIMAL(8,2)  NOT NULL,
    "stock_deducted" DECIMAL(8,2)  NOT NULL DEFAULT 0,
    "note"           TEXT,
    "created_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"     TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "dose_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "dose_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "dose_logs_medication_id_fkey" FOREIGN KEY ("medication_id") REFERENCES "medications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- NO ACTION (checked at the end of the statement): a schedule with history cannot be deleted on
    -- its own, but deleting the whole medication cascades through both tables.
    CONSTRAINT "dose_logs_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE NO ACTION ON UPDATE CASCADE,
    CONSTRAINT "dose_logs_amount_positive" CHECK ("amount" > 0),
    CONSTRAINT "dose_logs_stock_deducted_range" CHECK ("stock_deducted" >= 0 AND "stock_deducted" <= "amount"),
    -- A scheduled dose names its schedule and slot; an as-needed dose has no slot and cannot be skipped.
    CONSTRAINT "dose_logs_slot_needs_schedule" CHECK ("scheduled_for" IS NULL OR "schedule_id" IS NOT NULL),
    CONSTRAINT "dose_logs_skip_needs_slot" CHECK ("status" = 'TAKEN' OR "scheduled_for" IS NOT NULL),
    CONSTRAINT "dose_logs_taken_has_time" CHECK (("status" = 'TAKEN') = ("taken_at" IS NOT NULL)),
    CONSTRAINT "dose_logs_skipped_deducts_nothing" CHECK ("status" = 'TAKEN' OR "stock_deducted" = 0)
);
CREATE UNIQUE INDEX "dose_logs_schedule_id_scheduled_for_key" ON "dose_logs"("schedule_id", "scheduled_for");
CREATE INDEX "dose_logs_user_id_taken_at_idx" ON "dose_logs"("user_id", "taken_at");
CREATE INDEX "dose_logs_user_id_scheduled_for_idx" ON "dose_logs"("user_id", "scheduled_for");
CREATE INDEX "dose_logs_medication_id_taken_at_idx" ON "dose_logs"("medication_id", "taken_at");
-- As-needed safety checks look up recent taken doses of one medication.
CREATE INDEX "dose_logs_as_needed_taken_idx" ON "dose_logs"("medication_id", "taken_at") WHERE "scheduled_for" IS NULL AND "status" = 'TAKEN';

CREATE TABLE "refills" (
    "id"            UUID          NOT NULL,
    "medication_id" UUID          NOT NULL,
    "quantity"      DECIMAL(10,2) NOT NULL,
    "refilled_on"   DATE          NOT NULL,
    "note"          TEXT,
    "created_at"    TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "refills_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refills_medication_id_fkey" FOREIGN KEY ("medication_id") REFERENCES "medications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "refills_quantity_positive" CHECK ("quantity" > 0)
);
CREATE INDEX "refills_medication_id_refilled_on_idx" ON "refills"("medication_id", "refilled_on");
