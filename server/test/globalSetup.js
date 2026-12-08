// Runs once before all test files: rebuilds the test database schema from the migrations.
// Dropping the schema (rather than deleting rows) is required because task_events is
// append-only: even TRUNCATE is refused by its trigger.
export async function setup() {
  process.env.NODE_ENV = 'test';
  const { config } = await import('../src/config.js');

  const testDb = new URL(config.databaseUrl).pathname.slice(1);
  const devUrl = process.env.DATABASE_URL;
  if (!testDb.endsWith('_test') || config.databaseUrl === devUrl) {
    throw new Error(
      `Refusing to reset database "${testDb}": DATABASE_URL_TEST must name a separate database ending in "_test".`,
    );
  }

  const { pool } = await import('../src/db/pool.js');
  const { migrate } = await import('../src/db/migrate.js');
  try {
    await pool.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    await migrate(pool, { log: () => {} });
  } finally {
    await pool.end();
  }
}
