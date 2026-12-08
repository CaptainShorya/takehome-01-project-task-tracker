// Minimal migration runner. Applies every .sql file in ./migrations that has not been applied
// yet, in filename order, each inside its own transaction, and records it in schema_migrations.
//
// Usage: npm run db:migrate
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations', import.meta.url));

/**
 * @param {import('pg').Pool} pool
 * @param {{ log?: (msg: string) => void }} [options]
 * @returns {Promise<string[]>} names of the files applied in this run
 */
export async function migrate(pool, { log = console.log } = {}) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);

  const { rows } = await pool.query('SELECT name FROM schema_migrations');
  const alreadyApplied = new Set(rows.map((r) => r.name));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  const appliedNow = [];
  for (const file of files) {
    if (alreadyApplied.has(file)) continue;
    const sql = await readFile(join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw new Error(`Migration ${file} failed: ${err.message}`, { cause: err });
    } finally {
      client.release();
    }
    appliedNow.push(file);
    log(`applied ${file}`);
  }
  if (appliedNow.length === 0) log('database is up to date');
  return appliedNow;
}

// Run directly from the command line.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { pool } = await import('./pool.js');
  try {
    await migrate(pool);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
