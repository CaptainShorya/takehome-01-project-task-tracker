import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

/**
 * Gives each request an id (echoed in the X-Request-Id header) and logs one JSON line when the
 * response finishes. Bodies, cookies and query strings are never logged: they can contain
 * passwords, session tokens or search text.
 */
export function requestLog(req, res, next) {
  const startedAt = process.hrtime.bigint();
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);

  res.on('finish', () => {
    if (config.isTest) return;
    console.log(
      JSON.stringify({
        level: 'info',
        time: new Date().toISOString(),
        reqId: req.id,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e5) / 10,
        userId: req.user?.id,
      }),
    );
  });

  next();
}
