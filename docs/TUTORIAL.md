# Tutorial: your first day with Doseday

In about ten minutes you will run Doseday, add a daily medication and an as-needed one, take and
undo a dose, see an as-needed limit kick in, log a refill and read your adherence. You need Docker,
or Node 22 and PostgreSQL 16 (see the [README quick start](../README.md#quick-start)).

## 1. Start the app

```bash
docker compose up --build
```

Open <http://localhost:8080>. (With `npm run dev`, use <http://localhost:5173>.)

## 2. Create an account

Choose **Create an account**. Your browser's time zone is pre-selected; Doseday uses it to decide
when your day starts, so check it. After signing up you land on **Add medication**.

## 3. Add a daily medication

1. Name: `Vitamin C`, strength `500 mg`, stock `10`.
2. Under **Schedule**, keep **Every day**, set the time to a few minutes from now and save.

The medication page shows the schedule ("Once daily at …"), the stock, and a refill forecast: with
10 tablets at one a day it runs out in about ten days, so with the default 7-day lead time the badge
already says **Refill soon** or **Refill now**.

## 4. Take a dose, then undo it

Open **Today**. Your dose appears under its part of the day, marked **Due now** from an hour before.
Tap **Take**: the ring fills, the card is struck through and stock drops to 9. Tap **Undo**: the
dose is open again and stock is back to 10. (Taking it again later than the on-time window marks it
**Taken late**; never logging it marks it **Missed**.)

## 5. Add an as-needed medication

Add `Ibuprofen`, stock `20`, and choose **As needed** with "Most doses in 24 hours" `3` and "Hours
between doses" `6`. On **Today** it appears in the **As needed** column. Tap **Log dose**: the bar
shows "1 of 3 in the last 24 h" and the button is disabled with **Next dose allowed today hh:mm**.
The API enforces the same rule, so a second device can't get round it.

## 6. Log a refill

Open Vitamin C, enter `30` under **Stock & refills** and choose **Log refill**. Stock becomes 40 and
the forecast moves out by a month. **Refills** lists every medication by urgency.

## 7. Read your history

Open **History** for adherence, on-time rate, current and best streak, a day-by-day calendar and a
per-medication breakdown. Sign in as the demo account (`aisha@doseday.app` / `doseday-demo`) to see
six weeks of data.

## Where next

- Change your on-time window or time zone in **Settings**.
- Read [how slots and statuses work](ARCHITECTURE.md#dose-state-machine).
- Script it: every screen uses the [API](API.md).
