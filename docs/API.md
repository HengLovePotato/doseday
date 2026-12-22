# API reference

The REST API lives under `/api`. The full machine-readable contract is
[`openapi.yaml`](openapi.yaml) (exported from the running code with `npm run openapi:export`; CI
fails if it is stale). A running API also serves Swagger UI at
[`http://localhost:3000/api/docs`](http://localhost:3000/api/docs).

## Conventions

- **JSON in, JSON out.** Dates are `YYYY-MM-DD` in the user's time zone; instants are ISO 8601 UTC.
  Quantities are numbers with up to two decimals.
- **Authentication:** the `doseday_session` cookie set by register/login (browsers), or
  `Authorization: Bearer <token>` using the `token` from the same responses (scripts).
- **Authorisation:** everything is scoped to the signed-in user. Another user's ids, and malformed
  ids, return `404`.
- **Validation:** unknown fields are rejected. Failures return `422` with per-field messages.
- **Errors** always look like this:

```json
{
  "error": {
    "code": "AS_NEEDED_TOO_SOON",
    "message": "It is too soon since the last dose.",
    "details": { "nextAllowedAt": "2026-12-23T12:00:00.000Z", "takenInLast24h": 1 }
  }
}
```

| Status | Codes                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                                                                                                                                                                            |
| 404    | `NOT_FOUND`                                                                                                                                                                                                         |
| 409    | `EMAIL_TAKEN`, `DUPLICATE`, `ALREADY_TAKEN`, `ALREADY_SKIPPED`, `UNDO_FIRST`, `NOTHING_TO_UNDO`, `AS_NEEDED_TOO_SOON`, `AS_NEEDED_DAILY_LIMIT`, `SCHEDULE_HAS_HISTORY`, `MEDICATION_ARCHIVED`, `INSUFFICIENT_STOCK` |
| 422    | `VALIDATION_FAILED`, `INVALID_SCHEDULE`, `NOT_A_SLOT`, `SLOT_IN_FUTURE`, `SLOT_TOO_OLD`, `NOT_AS_NEEDED`                                                                                                            |
| 429    | `RATE_LIMITED` (register and login)                                                                                                                                                                                 |

## Endpoints

### Auth and health

| Method | Path                 | Description                                                               |
| ------ | -------------------- | ------------------------------------------------------------------------- |
| GET    | `/api/health`        | Liveness and database check (public).                                     |
| POST   | `/api/auth/register` | Create an account; sets the cookie, returns `{ user, token, expiresAt }`. |
| POST   | `/api/auth/login`    | Sign in; same response.                                                   |
| GET    | `/api/auth/session`  | `{ user }` or `{ user: null }` (public, never 401).                       |
| POST   | `/api/auth/logout`   | End the session (204).                                                    |
| GET    | `/api/auth/me`       | Profile and settings.                                                     |
| PATCH  | `/api/auth/me`       | Update `displayName`, `timezone`, `graceMinutes`.                         |

### Medications, schedules and refills

| Method | Path                                    | Description                                                                                 |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/api/medications?includeArchived=true` | List with schedules and refill forecast.                                                    |
| POST   | `/api/medications`                      | Create, optionally with a first `schedule` (same transaction).                              |
| GET    | `/api/medications/:id`                  | Detail with forecast, last 10 refills and 30-day adherence.                                 |
| PATCH  | `/api/medications/:id`                  | Edit details or correct `stockQuantity`.                                                    |
| POST   | `/api/medications/:id/archive`          | Hide from Today, forecasts and adherence; history kept.                                     |
| POST   | `/api/medications/:id/restore`          | Undo archive.                                                                               |
| DELETE | `/api/medications/:id`                  | Delete with schedules, doses and refills.                                                   |
| POST   | `/api/medications/:id/schedules`        | Add a schedule.                                                                             |
| PATCH  | `/api/schedules/:id`                    | Edit. With logged doses only `doseAmount`, `endDate`, limits and `instructions` may change. |
| POST   | `/api/schedules/:id/replace`            | End this schedule today and start the given timing tomorrow (or a later `startDate`).       |
| POST   | `/api/schedules/:id/end`                | Stop after today (a not-yet-started schedule is removed: `{ deleted: true }`).              |
| DELETE | `/api/schedules/:id`                    | Delete a schedule with no logged doses.                                                     |
| GET    | `/api/medications/:id/refills`          | Refill history.                                                                             |
| POST   | `/api/medications/:id/refills`          | Log a refill `{ quantity, refilledOn?, note? }`; adds to stock.                             |
| DELETE | `/api/refills/:id`                      | Remove a mistaken refill; refused with `INSUFFICIENT_STOCK` if already used.                |
| GET    | `/api/refills/forecast`                 | Forecast for every active medication, most urgent first.                                    |

Schedule body:

```json
{
  "kind": "WEEKLY",
  "times": ["09:00"],
  "daysOfWeek": [1, 4],
  "doseAmount": 2,
  "startDate": "2026-12-23",
  "endDate": null,
  "instructions": "With breakfast"
}
```

`DAILY` needs `times`; `WEEKLY` adds `daysOfWeek` (1 = Monday … 7 = Sunday); `INTERVAL` adds
`intervalDays` (2–365, counted from `startDate`); `AS_NEEDED` takes `maxPerDay` (1–24) and
`minHoursBetween` (0–72) instead of times.

Forecast object:

```json
{
  "stock": 20,
  "dailyUse": 2,
  "daysLeft": 10,
  "runsOutOn": "2027-01-02",
  "refillBy": "2026-12-26",
  "status": "soon"
}
```

`status` is `out`, `refill_now` (refill-by date reached), `soon` (within 7 days), `ok` or
`no_schedule`. `runsOutOn` is the first day the stock can't cover the planned doses.

### Doses, Today and insights

| Method | Path                                     | Description                                                                                             |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| GET    | `/api/today?date=YYYY-MM-DD`             | Slots with statuses, as-needed medications with limits, refill alerts and a summary. Defaults to today. |
| POST   | `/api/doses/slot`                        | `{ scheduleId, scheduledFor, action: "take" \| "skip" \| "undo", takenAt?, note? }`; returns the slot.  |
| POST   | `/api/doses/as-needed`                   | `{ scheduleId, takenAt?, amount?, note? }`; 409 with `nextAllowedAt` when a limit would be broken.      |
| GET    | `/api/doses?from&to&medicationId&limit`  | Logged doses, newest first (default last 30 days, at most 500).                                         |
| DELETE | `/api/doses/:id`                         | Delete any logged dose and return its stock.                                                            |
| GET    | `/api/insights/adherence?days=7\|30\|90` | Totals, day-by-day statuses, per-medication rates, current and longest streak.                          |

Slot `status` values: `upcoming`, `due` (from 60 minutes before), `taken`, `taken_late` (after the
grace window), `skipped`, `missed` (grace window passed, nothing logged). `scheduledFor` must be the
exact instant returned by `/api/today`. Doses can be logged from today back 30 days, never ahead.

## Example session with curl

```bash
# Sign in and keep the token
TOKEN=$(curl -s localhost:3000/api/auth/login -H 'content-type: application/json' \
  -d '{"email":"aisha@doseday.app","password":"doseday-demo"}' | jq -r .token)

# What's due today
curl -s localhost:3000/api/today -H "authorization: Bearer $TOKEN" | jq '.slots[] | {medicationName, time, status}'

# Take the first open slot
SLOT=$(curl -s localhost:3000/api/today -H "authorization: Bearer $TOKEN" | jq -c '[.slots[] | select(.log == null)][0]')
curl -s localhost:3000/api/doses/slot -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d "$(jq -c '{scheduleId, scheduledFor, action: "take"}' <<<"$SLOT")" | jq .status
```
