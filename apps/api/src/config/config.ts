export interface AppConfig {
  databaseUrl: string;
  port: number;
  corsOrigins: string[];
  cookieSecure: boolean;
  sessionTtlDays: number;
  bcryptRounds: number;
  authRateLimit: number;
}

function intFrom(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max} (got "${raw}").`);
  }
  return value;
}

/** Reads and validates configuration from the environment once at start-up. */
export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const databaseUrl = overrides.databaseUrl ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env.');
  }
  return {
    databaseUrl,
    port: intFrom('PORT', 3000, 1, 65_535),
    corsOrigins: (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    sessionTtlDays: intFrom('SESSION_TTL_DAYS', 30, 1, 365),
    bcryptRounds: intFrom('BCRYPT_ROUNDS', 12, 4, 15),
    authRateLimit: intFrom('AUTH_RATE_LIMIT', 10, 1, 10_000),
    ...overrides,
  };
}
