import { Router } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import { pool } from '../db/pool.js';
import { requireManager } from '../policies/access.js';

export const usersRouter = Router();

// GET /api/users?q=  (managers only: feeds the owner and member pickers)
usersRouter.get('/', requireAuth, requireManager, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const { rows } = await pool.query(
    `SELECT id, name, email, role FROM users
     WHERE $1 = '' OR name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%'
     ORDER BY name, id LIMIT 200`,
    [q],
  );
  res.json({ items: rows });
});
