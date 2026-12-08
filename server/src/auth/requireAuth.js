import { unauthenticated } from '../errors.js';
import { SESSION_COOKIE, findUserBySessionToken } from './sessions.js';

/**
 * Middleware: rejects the request with 401 unless it carries a valid session cookie.
 * On success, req.user = { id, email, name, role }.
 */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw unauthenticated();

  const user = await findUserBySessionToken(token);
  if (!user) throw unauthenticated('Your session has expired. Please sign in again.');

  req.user = user;
  next();
}
