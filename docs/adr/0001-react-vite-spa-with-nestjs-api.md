---
status: accepted
date: 2026-12-23
---

# React + Vite single-page app with a separate NestJS API

## Context and problem statement

Doseday needs several interactive screens (a Today checklist that updates as you tap, forms with
conditional fields, charts) and a JSON API that other clients or scripts could use later. Which
application shape should the TypeScript full-stack app take?

## Decision drivers

- Clear boundary between UI and business rules, with an API contract that can be documented.
- Dependency injection and module structure for a growing set of services.
- Fast local development and a static frontend that is cheap to host.
- Variety across this portfolio: recent apps used Next.js, SvelteKit and React Router framework mode.

## Considered options

1. React (Vite) SPA + NestJS API + Prisma.
2. Next.js App Router with Route Handlers.
3. React Router framework mode (SSR, loaders/actions).

## Decision outcome

Chosen option: **1. React (Vite) SPA + NestJS API**, because it gives a hard API boundary with an
exported OpenAPI document, NestJS modules/guards/pipes fit the auth and validation needs, and the web
build is plain static files behind nginx.

### Consequences

- Good: the API is usable on its own (Bearer tokens, Swagger UI); the domain layer has no UI
  coupling; the web container is tiny.
- Good: TanStack Query handles caching, refetching and invalidation of server state.
- Bad: two processes in development (`npm run dev` starts both) and no server rendering. Acceptable
  for a signed-in, personal app where SEO is irrelevant.
- Bad: types are duplicated between API DTOs and `apps/web/src/api/types.ts`; the OpenAPI file is the
  contract that keeps them honest.
