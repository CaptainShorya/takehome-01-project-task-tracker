// Dashboard numbers (docs/spec.md sections 8.4 and 8.8). Every query sees only the projects the
// viewer may see, and skips archived projects and deleted tasks. "Today" and the week bounds come
// from the clock in JavaScript and go to SQL as parameters, so tests can pin the clock.
import { STATUSES } from '@tt/shared';
import { addDays, weekInfo } from '../clock.js';
import { pool } from '../db/pool.js';
import { projectVisibility } from '../policies/access.js';

const WEEKS_SHOWN = 8;

/** "Visible, live projects" as a CTE named vp. Appends the viewer id to `params` when needed. */
function visibleProjects(user, params) {
  return `vp AS (SELECT p.id FROM projects p WHERE p.archived_at IS NULL AND ${projectVisibility(user, 'p', params)})`;
}

export async function getDashboard(user, now = new Date()) {
  const { today, weekStart, weekEnd, timezone } = weekInfo(now);
  const firstWeek = addDays(weekStart, -7 * (WEEKS_SHOWN - 1));
  const startOfWeekLocal = '$1::date::timestamp AT TIME ZONE $4';

  // Each query builds its own parameter list: $1.. are the dates and zone, the viewer comes last.
  const base = (...dates) => {
    const params = [...dates];
    return { params, cte: visibleProjects(user, params) };
  };

  const headline = base(weekStart, today, weekEnd, timezone);
  const byStatus = base();
  const completions = base(firstWeek, timezone);
  const people = base(today);
  const unassigned = base(today);

  const [headlineRes, statusRes, completionRes, peopleRes, unassignedRes] = await Promise.all([
    pool.query(
      `WITH ${headline.cte}
       SELECT count(*) FILTER (WHERE t.status <> 'done')::int AS open,
              count(*) FILTER (WHERE t.status <> 'done' AND t.due_date < $2::date)::int AS overdue,
              count(*) FILTER (WHERE t.status <> 'done' AND t.due_date >= $2::date AND t.due_date <= $3::date)::int AS due_this_week,
              count(*) FILTER (WHERE t.status = 'done' AND t.completed_at >= (${startOfWeekLocal}))::int AS completed_this_week
       FROM tasks t JOIN vp ON vp.id = t.project_id WHERE t.deleted_at IS NULL`,
      headline.params,
    ),
    pool.query(
      `WITH ${byStatus.cte}
       SELECT t.status, count(*)::int AS count FROM tasks t JOIN vp ON vp.id = t.project_id
       WHERE t.deleted_at IS NULL GROUP BY t.status`,
      byStatus.params,
    ),
    pool.query(
      `WITH ${completions.cte}
       SELECT date_trunc('week', t.completed_at AT TIME ZONE $2)::date AS week, count(*)::int AS count
       FROM tasks t JOIN vp ON vp.id = t.project_id
       WHERE t.deleted_at IS NULL AND t.status = 'done' AND t.completed_at >= ($1::date::timestamp AT TIME ZONE $2)
       GROUP BY 1`,
      completions.params,
    ),
    // Everyone who belongs to a visible project, with their open and overdue counts (zero is a real answer).
    pool.query(
      `WITH ${people.cte}
       SELECT u.id, u.name,
              count(t.id) FILTER (WHERE t.status <> 'done')::int AS open,
              count(t.id) FILTER (WHERE t.status <> 'done' AND t.due_date < $1::date)::int AS overdue
       FROM users u
       JOIN (SELECT DISTINCT pm.user_id FROM project_members pm JOIN vp ON vp.id = pm.project_id) m ON m.user_id = u.id
       LEFT JOIN (task_assignees ta
                  JOIN tasks t ON t.id = ta.task_id AND t.deleted_at IS NULL
                  JOIN vp ON vp.id = t.project_id) ON ta.user_id = u.id
       GROUP BY u.id, u.name
       ORDER BY open DESC, overdue DESC, u.name, u.id`,
      people.params,
    ),
    pool.query(
      `WITH ${unassigned.cte}
       SELECT count(*)::int AS open,
              count(*) FILTER (WHERE t.due_date < $1::date)::int AS overdue
       FROM tasks t JOIN vp ON vp.id = t.project_id
       WHERE t.deleted_at IS NULL AND t.status <> 'done'
         AND NOT EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id)`,
      unassigned.params,
    ),
  ]);

  const h = headlineRes.rows[0];
  const statusCounts = new Map(statusRes.rows.map((r) => [r.status, r.count]));
  const weekCounts = new Map(completionRes.rows.map((r) => [r.week, r.count]));

  return {
    asOf: today,
    weekStart,
    weekEnd,
    timezone,
    headline: { open: h.open, overdue: h.overdue, dueThisWeek: h.due_this_week, completedThisWeek: h.completed_this_week },
    byStatus: STATUSES.map((status) => ({ status, count: statusCounts.get(status) ?? 0 })),
    byAssignee: [
      ...peopleRes.rows.map((r) => ({ user: { id: r.id, name: r.name }, open: r.open, overdue: r.overdue })),
      { user: null, open: unassignedRes.rows[0].open, overdue: unassignedRes.rows[0].overdue },
    ].sort((a, b) => b.open - a.open), // stable: people keep their name order, Unassigned sorts by its count
    completionsByWeek: Array.from({ length: WEEKS_SHOWN }, (_, i) => {
      const date = addDays(firstWeek, 7 * i);
      return { weekStart: date, count: weekCounts.get(date) ?? 0 };
    }),
  };
}
