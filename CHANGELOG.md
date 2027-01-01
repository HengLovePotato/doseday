# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-23

### Added

- Accounts with registration, sign-in, sign-out and profile settings (name, time zone, on-time
  window); opaque hashed sessions in an httpOnly cookie or as a Bearer token; rate-limited auth.
- Medications with strength, form, counted unit, stock, refill lead time, colour and notes;
  archive, restore and delete.
- Schedules: daily, chosen weekdays, every _n_ days and as needed (24-hour maximum, minimum gap),
  with start and end dates; timing locks once doses are logged, with replace-from-tomorrow and end.
- Today timeline with take, skip and undo, statuses (upcoming, due, taken, taken late, skipped,
  missed), day navigation and back-filling up to 30 days.
- As-needed dose logging that enforces the rolling 24-hour maximum and minimum gap, including
  back-dated entries, and reports the next allowed time.
- Stock tracking with exact undo, refills, stock correction and a day-by-day refill forecast with
  refill-by dates and alerts.
- Adherence insights over 7, 30 and 90 days: on-time rate, calendar, per-medication rates and
  streaks.
- Seed script with two demo accounts and six weeks of history.
- REST API with an exported OpenAPI document and Swagger UI.
- Tests: domain unit tests, API integration tests against PostgreSQL with a schema drift check, web
  component tests and Playwright journeys on desktop and mobile.
- Docker images, docker compose stack, GitHub Actions CI, Dependabot, issue and PR templates.
- Documentation: README, architecture (C4), database, API, tutorial, how-to guides, ADRs and
  Mermaid diagrams.

[Unreleased]: https://github.com/HengLovePotato/doseday/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/HengLovePotato/doseday/releases/tag/v0.1.0
