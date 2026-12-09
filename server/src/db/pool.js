import pg from 'pg';
import { config } from '../config.js';

// By default pg turns a DATE column into a JavaScript Date at local midnight, which can shift
// the day when the server's timezone differs from the data's. Due dates are calendar dates,
// so keep them as plain 'YYYY-MM-DD' strings.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  // Hosted databases (Supabase) require TLS. Set DATABASE_SSL=true there; leave unset locally.
  // The pooler's certificate chain isn't in Node's trust store, so the chain isn't verified,
  // but the connection is still encrypted.
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

/** Run one parameterised query outside a transaction. */
export function query(text, params) {
  return pool.query(text, params);
}
