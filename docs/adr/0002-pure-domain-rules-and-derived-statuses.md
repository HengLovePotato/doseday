---
status: accepted
date: 2026-12-23
---

# Pure domain rules, with slot statuses derived instead of stored

## Context and problem statement

The core of Doseday is time-based: which doses are due today in the user's zone, when a dose counts
as missed, adherence and streaks, as-needed limits, and when stock runs out. Should expected doses
be materialised as rows (for example, a nightly job creating tomorrow's slots), and where should the
rules live?

## Decision drivers

- Correct behaviour across time zones and daylight-saving changes.
- Changing the grace window should re-label history consistently.
- Rules must be unit-testable quickly and exhaustively.
- No background jobs to operate.

## Considered options

1. Materialise every slot as a row; update statuses with a scheduler.
2. Store only what the person logged; derive slots and statuses on read from schedules + clock.

## Decision outcome

Chosen option: **2. Derive slots on read.** `dose_logs` only holds taken/skipped doses (with the slot
instant they answer). `schedule.ts` expands schedules into occurrences for any date range;
`dose-status.ts` turns occurrence + log + now into `upcoming/due/taken/taken_late/skipped/missed`.
All of this is pure TypeScript in `apps/api/src/domain`, with services doing only I/O.

### Consequences

- Good: no cron jobs; changing the grace window or adding a past-dated schedule just works.
- Good: 50+ fast unit tests cover DST gaps, interval counting, rolling 24-hour windows, streak edge
  cases and stock simulation without a database.
- Good: a unique index on `(schedule_id, scheduled_for)` is enough to make each slot loggable once.
- Bad: editing a schedule's timing would silently change history, so timing is locked once a dose is
  logged and changes go through _replace_ (old schedule ends today, new starts tomorrow).
- Bad: reads compute occurrences each time. For one person's medications over 90–180 days this is a
  few thousand objects, which is cheap; a multi-patient product would need caching or summaries.
