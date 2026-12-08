import { query } from '../db/pool.js';

/** Includes password_hash: only for the login check. Never send this row to the client. */
export async function findUserForLogin(email) {
  const { rows } = await query('SELECT id, email, name, role, password_hash FROM users WHERE email = $1', [email]);
  return rows[0] ?? null;
}

/** The shape of a user that is safe to return from the API. */
export function toPublicUser(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
