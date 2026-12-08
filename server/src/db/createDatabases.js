// One-off local setup: creates the development and test databases named in DATABASE_URL and
// DATABASE_URL_TEST if they do not exist yet. Hosted databases (Supabase) already exist, so
// this is only for local development.
//
// Usage: npm run db:create
import pg from 'pg';
import '../config.js'; // loads server/.env

const SAFE_NAME = /^[a-z_][a-z0-9_]*$/;

function databaseName(url) {
  const name = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!SAFE_NAME.test(name)) {
    throw new Error(`Database name "${name}" must be lowercase letters, digits and underscores.`);
  }
  return name;
}

const urls = [process.env.DATABASE_URL, process.env.DATABASE_URL_TEST].filter(Boolean);
if (urls.length === 0) throw new Error('Set DATABASE_URL (and DATABASE_URL_TEST) in server/.env first.');

// Connect to the built-in "postgres" maintenance database to issue CREATE DATABASE.
const adminUrl = new URL(urls[0]);
adminUrl.pathname = '/postgres';
const client = new pg.Client({ connectionString: adminUrl.toString() });

try {
  await client.connect();
  for (const url of urls) {
    const name = databaseName(url);
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount > 0) {
      console.log(`database "${name}" already exists`);
    } else {
      // Identifiers cannot be bound as parameters; the name was validated against SAFE_NAME above.
      await client.query(`CREATE DATABASE "${name}"`);
      console.log(`created database "${name}"`);
    }
  }
} catch (err) {
  console.error(`Could not create databases: ${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
