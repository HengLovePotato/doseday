// Local development convenience: read apps/api/.env when the process environment does not
// already define the database URL. Docker and CI pass real environment variables instead.
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file; loadConfig() reports what is missing.
  }
}
