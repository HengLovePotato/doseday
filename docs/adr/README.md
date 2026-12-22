# Architecture decision records

Decisions are recorded in the [MADR](https://adr.github.io/madr/) format. Add a new record by
copying the structure of an existing one with the next number; don't rewrite accepted records,
supersede them.

| #                                                       | Decision                                                        | Status   |
| ------------------------------------------------------- | --------------------------------------------------------------- | -------- |
| [0001](0001-react-vite-spa-with-nestjs-api.md)          | React + Vite single-page app with a separate NestJS API         | Accepted |
| [0002](0002-pure-domain-rules-and-derived-statuses.md)  | Pure domain rules, with slot statuses derived instead of stored | Accepted |
| [0003](0003-opaque-session-cookie.md)                   | Opaque, hashed sessions in an httpOnly cookie (or Bearer)       | Accepted |
| [0004](0004-prisma-with-hand-written-sql-migrations.md) | Prisma Client with hand-written SQL migrations and a drift test | Accepted |
