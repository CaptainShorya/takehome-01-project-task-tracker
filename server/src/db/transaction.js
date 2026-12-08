import { pool } from './pool.js';

/**
 * Runs `fn(client)` inside one database transaction.
 * Commits if fn resolves, rolls back if it throws, and always returns the connection to the pool.
 * Every change and the history event describing it are written through the same client, so
 * they are saved together or not at all.
 *
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
