# Contributing to Doseday

Thanks for helping! This guide covers setup, conventions and what a good pull request looks like.

## Setup

Follow the [local quick start](README.md#locally): Node 22.12+, PostgreSQL 16, `npm install`,
`apps/api/.env` from the example, `npm run db:migrate && npm run db:seed`, then `npm run dev`.
Create a second database for tests (`doseday_test`, see `TEST_DATABASE_URL`).

## Workflow

1. Open an issue for anything larger than a small fix, so the approach can be agreed first.
2. Branch from `main` (`feat/caregiver-invites`, `fix/dst-slot`).
3. Make the change with tests. Keep business rules in `apps/api/src/domain` as pure functions and
   test them there; services do I/O only.
4. Run the checks below, then open a PR using the template.

## Checks

```bash
npm run lint && npm run format:check && npm run typecheck
npm test                     # API unit + integration (needs TEST_DATABASE_URL), web tests
npm run openapi:export       # if you touched controllers or DTOs; commit docs/openapi.yaml
npm run build && npm run db:seed && npm run test:e2e   # if you changed a user flow
```

## Conventions

- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):
  `feat(doses): …`, `fix(web): …`, `docs: …`, `test(api): …`, `chore: …`, `ci: …`, `build: …`.
- **Database changes** are new migration folders with hand-written SQL plus the matching change to
  `schema.prisma`. Never edit an applied migration; the runner refuses changed checksums and the
  drift test checks both sides ([DATABASE.md](docs/DATABASE.md#migrations)).
- **Errors** use the `{ error: { code, message, details } }` envelope. Add new business-rule codes to
  `domain/errors.ts` and to [API.md](docs/API.md).
- **Ownership:** every query must be scoped to the signed-in user; add an integration test showing
  another user gets 404.
- **UI:** accessible names on interactive elements (tests query by role and label), no browser
  dialogs, works at phone width.
- **Docs:** update the README, `docs/` and `CHANGELOG.md` (_Unreleased_) for user-visible changes.
  Record significant design choices as a new [ADR](docs/adr/README.md).

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
