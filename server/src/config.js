// Reads and checks configuration once, at startup. Everything else imports `config` from here
// instead of reading process.env directly.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Load server/.env for local development. Variables that are already set (e.g. by Render or by
// the test runner) win: process.loadEnvFile does not overwrite them.
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy server/.env.example to server/.env and fill it in.`);
  }
  return value;
}

function validTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    throw new Error(`APP_TIMEZONE "${tz}" is not a valid IANA timezone (e.g. "UTC", "Europe/London").`);
  }
}

// Vitest sets VITEST=true. Checking it (not only NODE_ENV) guarantees tests can never run
// against the development database by accident.
const nodeEnv = process.env.VITEST ? 'test' : (process.env.NODE_ENV ?? 'development');

export const config = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: nodeEnv === 'test' ? required('DATABASE_URL_TEST') : required('DATABASE_URL'),
  appTimezone: validTimezone(process.env.APP_TIMEZONE ?? 'UTC'),
  // Extra origins allowed to send state-changing requests (same-origin is always allowed).
  extraAllowedOrigins: (process.env.APP_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  // bcrypt work factor. 12 in real use; tests lower it via BCRYPT_COST to stay fast.
  bcryptCost: Number(process.env.BCRYPT_COST ?? 12),
  sessionTtlDays: 7,
});
