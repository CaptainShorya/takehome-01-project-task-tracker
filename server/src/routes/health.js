import { Router } from 'express';
import { query } from '../db/pool.js';

export const healthRouter = Router();

// GET /api/health: used to wake the free-tier host and to tell "app down" from "database down".
healthRouter.get('/', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ ok: true, db: 'up' });
  } catch {
    res.status(503).json({ ok: false, db: 'down' });
  }
});
