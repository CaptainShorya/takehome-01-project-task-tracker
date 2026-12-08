import { Router } from 'express';
import { ERROR_CODES, loginSchema } from '@tt/shared';
import { AppError } from '../errors.js';
import { dummyPasswordHash, verifyPassword } from '../auth/password.js';
import { createLoginRateLimiter } from '../auth/rateLimit.js';
import { requireAuth } from '../auth/requireAuth.js';
import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  deleteExpiredSessions,
  deleteSession,
  setSessionCookie,
} from '../auth/sessions.js';
import { findUserForLogin, toPublicUser } from '../services/users.js';

/** A factory (not a module-level router) so each app instance gets its own rate-limit counters. */
export function createAuthRouter({ limiter = createLoginRateLimiter() } = {}) {
  const router = Router();

  // POST /api/auth/login  { email, password }  →  200 { user } and a session cookie
  router.post('/login', async (req, res) => {
    const { email, password } = loginSchema.parse(req.body ?? {});

    const limitKey = `${req.ip}|${email}`;
    const limit = limiter.check(limitKey);
    if (limit.limited) {
      res.set('Retry-After', String(limit.retryAfterSeconds));
      throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many failed sign-in attempts. Try again in a few minutes.');
    }

    const user = await findUserForLogin(email);
    const passwordOk = await verifyPassword(password, user?.password_hash ?? (await dummyPasswordHash()));

    if (!user || !passwordOk) {
      limiter.recordFailure(limitKey);
      // Same message for "no such email" and "wrong password", so accounts cannot be discovered.
      throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Email or password is incorrect.');
    }

    limiter.reset(limitKey);
    await deleteExpiredSessions(user.id);
    const { token, expiresAt } = await createSession(user.id);
    setSessionCookie(res, token, expiresAt);
    res.json({ user: toPublicUser(user) });
  });

  // POST /api/auth/logout  →  204. Safe to call when already signed out.
  router.post('/logout', async (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) await deleteSession(token);
    clearSessionCookie(res);
    res.status(204).end();
  });

  // GET /api/auth/me  →  200 { user } or 401
  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
