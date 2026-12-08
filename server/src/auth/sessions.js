import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { query } from '../db/pool.js';

export const SESSION_COOKIE = 'sid';

/** The database stores only this hash, never the token itself. */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** Creates a session row and returns the raw token to put in the cookie. */
export async function createSession(userId) {
  const token = randomBytes(32).toString('base64url'); // 256 bits of randomness
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000);
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token),
    userId,
    expiresAt,
  ]);
  return { token, expiresAt };
}

/** Returns the signed-in user for a cookie token, or null if the session is unknown or expired. */
export async function findUserBySessionToken(token) {
  const { rows } = await query(
    `SELECT u.id, u.email, u.name, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function deleteSession(token) {
  await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
}

/** Housekeeping on login, so expired rows do not pile up. */
export async function deleteExpiredSessions(userId) {
  await query('DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()', [userId]);
}

export function setSessionCookie(res, token, expiresAt) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true, // page JavaScript cannot read it, so an XSS bug cannot steal it
    secure: config.isProduction, // HTTPS only in production (localhost is plain HTTP)
    sameSite: 'lax', // not sent on cross-site POSTs: first layer of CSRF defence
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: config.isProduction, sameSite: 'lax', path: '/' });
}
