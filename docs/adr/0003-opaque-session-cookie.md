---
status: accepted
date: 2026-12-23
---

# Opaque, hashed sessions in an httpOnly cookie (or Bearer)

## Context and problem statement

The browser app and possible scripts both need to authenticate. Health-adjacent data deserves
sessions that can be revoked immediately and tokens that are useless if the database leaks.

## Decision drivers

- Immediate logout and expiry, without a deny-list.
- No tokens readable by JavaScript in the browser.
- Simple to call from curl or another client.

## Considered options

1. Stateless JWT in `localStorage`, sent as a Bearer header.
2. Stateless JWT in a cookie.
3. Opaque random token stored hashed in a `sessions` table, sent as an httpOnly cookie, with Bearer
   accepted as an alternative.

## Decision outcome

Chosen option: **3.** Login creates 32 random bytes (base64url), stores only their SHA-256 and sets
`doseday_session` with `HttpOnly; SameSite=Lax` (`Secure` when `COOKIE_SECURE=true`). The same token
is returned in the body for API clients. A global guard looks the hash up on each request.

### Consequences

- Good: logout deletes the row; expired sessions are rejected and removed; a database dump holds no
  usable tokens.
- Good: the web app calls the API on the same origin (Vite proxy in development, nginx in Docker),
  so `SameSite=Lax` plus JSON-only endpoints protects against cross-site request forgery without a
  separate CSRF token; CORS is off unless `CORS_ORIGINS` is set.
- Bad: one indexed database lookup per request. Fine at this scale.
- Bad: the API must sit behind the same origin as the web app (or use Bearer tokens) for the cookie
  to work.
