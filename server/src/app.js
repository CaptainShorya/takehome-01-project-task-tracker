import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { errorHandler, notFound } from './errors.js';
import { csrfGuard } from './middleware/csrfGuard.js';
import { requestLog } from './middleware/requestLog.js';
import { createAuthRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { healthRouter } from './routes/health.js';
import { projectsRouter } from './routes/projects.js';
import { tasksRouter } from './routes/tasks.js';
import { usersRouter } from './routes/users.js';

const CLIENT_DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));

/**
 * Builds the Express app without starting it, so tests can call it directly with supertest.
 * Express 5 forwards errors thrown in async handlers to errorHandler automatically.
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // On Render, requests arrive through one proxy hop; trust it so req.ip is the real client IP
  // (the login rate limit is keyed on it).
  if (config.isProduction) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(requestLog);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // ---- JSON API ----
  const api = express.Router();
  api.use(csrfGuard(config.extraAllowedOrigins));
  api.use('/health', healthRouter);
  api.use('/auth', createAuthRouter());
  api.use('/users', usersRouter);
  api.use('/projects', projectsRouter);
  api.use('/tasks', tasksRouter);
  api.use(dashboardRouter); // /dashboard and /alerts
  api.use(() => {
    throw notFound('No such API endpoint.');
  });
  app.use('/api', api);

  // ---- Built React app (production) ----
  // In development Vite serves the client on :5173 and proxies /api here instead.
  if (existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST, { index: false }));
    // Any other GET is a client-side route (e.g. /tasks/123): serve index.html and let React route it.
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.set('Cache-Control', 'no-cache');
      res.sendFile(join(CLIENT_DIST, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
