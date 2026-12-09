import { Router } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import { uuidParam } from '../policies/access.js';
import { countAlerts, dismissAlert, listAlerts } from '../services/alerts.js';
import { getDashboard } from '../services/dashboard.js';

// Mounted at /api, so these are GET /api/dashboard, GET /api/alerts, ...
export const dashboardRouter = Router();

dashboardRouter.get('/dashboard', requireAuth, async (req, res) => {
  res.json(await getDashboard(req.user));
});

dashboardRouter.get('/alerts', requireAuth, async (req, res) => {
  res.json(await listAlerts(req.user));
});

dashboardRouter.get('/alerts/count', requireAuth, async (req, res) => {
  res.json({ count: await countAlerts(req.user) });
});

dashboardRouter.post('/alerts/:taskId/dismiss', requireAuth, async (req, res) => {
  res.json(await dismissAlert(req.user, uuidParam(req.params.taskId)));
});
