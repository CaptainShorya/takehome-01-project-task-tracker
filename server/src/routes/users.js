import { Router } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import { pool } from '../db/pool.js';
import { isManager, requireManager } from '../policies/access.js';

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

// GET /api/people  (anyone signed in: the people they may pick as an assignee in filters and bulk actions)
// Managers see everyone. A member sees only people who share a project with them, and only
// the id and name, so colleagues in other projects and everyone's email stay hidden.
usersRouter.get('/people', requireAuth, async (req, res) => {
  const { rows } = isManager(req.user)
    ? await pool.query('SELECT id, name FROM users ORDER BY name, id LIMIT 500')
    : await pool.query(
        `SELECT u.id, u.name FROM users u
         WHERE u.id = $1
            OR u.id IN (SELECT theirs.user_id FROM project_members theirs
                        JOIN project_members mine ON mine.project_id = theirs.project_id AND mine.user_id = $1)
         ORDER BY u.name, u.id LIMIT 500`,
        [req.user.id],
      );
  res.json({ items: rows });
});
