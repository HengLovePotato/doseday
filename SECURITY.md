# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Report them privately with a
[GitHub security advisory](https://github.com/HengLovePotato/doseday/security/advisories/new),
including the steps to reproduce, the impact you expect and any suggested fix. You should get a reply
within a week. Please give us a reasonable time to fix the issue before disclosing it.

Never include real people's health information in a report; use the demo accounts.

## How Doseday protects data

- Passwords are hashed with bcrypt; login failures return the same message and take similar time
  whether or not the email exists.
- Sessions are 256-bit random tokens stored only as SHA-256 hashes, sent in an `HttpOnly`,
  `SameSite=Lax` cookie (`Secure` with `COOKIE_SECURE=true`), and deleted on logout or expiry.
- Every query is scoped to the signed-in user; other users' ids return 404.
- Request bodies are validated strictly and unknown fields rejected; database CHECK constraints back
  up the rules.
- Login and registration are rate limited per IP.
- `helmet` sets API security headers; nginx adds a Content Security Policy, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff` and a referrer policy.
- No secrets are committed: configuration comes from environment variables (`.env.example` files
  contain placeholders only).

## Deployment checklist

- Serve over HTTPS and set `COOKIE_SECURE=true`.
- Use a strong, unique database password and restrict network access to PostgreSQL.
- Set `SEED_DEMO=false` so the demo accounts aren't recreated.
- Keep dependencies current (Dependabot is configured) and back up the database.
