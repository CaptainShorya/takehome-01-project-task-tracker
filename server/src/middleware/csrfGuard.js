import { ERROR_CODES } from '@tt/shared';
import { AppError } from '../errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for state-changing requests (POST/PUT/PATCH/DELETE), on top of SameSite=Lax:
 *
 * 1. If the browser sent an Origin header, it must be this site (same host as the request) or
 *    one of the configured extra origins. Browsers always send Origin on cross-site POSTs.
 * 2. A request with a body must be JSON. An HTML form on another site can only send
 *    form-encoded or text bodies, and a cross-site fetch with a JSON content type would need
 *    a CORS preflight, which this server never approves.
 *
 * @param {string[]} extraAllowedOrigins
 */
export function csrfGuard(extraAllowedOrigins) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get('Origin');
    if (origin && !isAllowedOrigin(origin, req.get('Host'), extraAllowedOrigins)) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Cross-origin request rejected.');
    }

    const hasBody = Number(req.get('Content-Length') ?? 0) > 0 || req.get('Transfer-Encoding') !== undefined;
    if (hasBody && !req.is('application/json')) {
      throw new AppError(415, ERROR_CODES.UNSUPPORTED_MEDIA_TYPE, 'Requests must be sent as JSON.');
    }

    next();
  };
}

function isAllowedOrigin(origin, host, extraAllowedOrigins) {
  if (extraAllowedOrigins.includes(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false; // e.g. "null" origin from sandboxed frames
  }
}
