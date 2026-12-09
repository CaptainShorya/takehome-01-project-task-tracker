// Overdue alerts (docs/spec.md section 8.5). An alert is a visible, overdue, not-done task that
// the viewer has not dismissed *for its current due date*. Dismissing stores the task's
// due_date_revision; any later due date change bumps the revision, so the alert comes back.
import { ERROR_CODES } from '@tt/shared';
import { today } from '../clock.js';
import { pool } from '../db/pool.js';
import { AppError, notFound } from '../errors.js';
import { projectVisibility } from '../policies/access.js';

/** WHERE clause shared by the list and the count, so the badge always equals the list length. */
function activeAlertsWhere(user, todayDate) {
  const params = [todayDate, user.id];
  const visible = projectVisibility(user, 'p', params);
  const where = `t.deleted_at IS NULL AND p.archived_at IS NULL AND ${visible}
    AND t.status <> 'done' AND t.due_date < $1::date
    AND NOT EXISTS (SELECT 1 FROM alert_dismissals d
                    WHERE d.user_id = $2 AND d.task_id = t.id AND d.due_date_revision = t.due_date_revision)`;
  return { where, params };
}

export async function countAlerts(user, now = new Date()) {
  const { where, params } = activeAlertsWhere(user, today(now));
  const { rows } = await pool.query(`SELECT count(*)::int AS count FROM tasks t JOIN projects p ON p.id = t.project_id WHERE ${where}`, params);
  return rows[0].count;
}

export async function listAlerts(user, now = new Date()) {
  const { where, params } = activeAlertsWhere(user, today(now));
  const { rows } = await pool.query(
    `SELECT t.id, t.number, t.title, t.status, t.priority, t.due_date, ($1::date - t.due_date)::int AS days_overdue,
            p.id AS project_id, p.key AS project_key, p.name AS project_name,
            EXISTS (SELECT 1 FROM task_assignees me WHERE me.task_id = t.id AND me.user_id = $2) AS can_dismiss,
            COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY u.name, u.id)
                      FROM task_assignees a JOIN users u ON u.id = a.user_id WHERE a.task_id = t.id), '[]') AS assignees
     FROM tasks t JOIN projects p ON p.id = t.project_id
     WHERE ${where}
     ORDER BY t.due_date ASC, t.id`,
    params,
  );
  const items = rows.map((r) => ({
    task: {
      id: r.id,
      ref: `${r.project_key}-${r.number}`,
      title: r.title,
      status: r.status,
      priority: r.priority,
      dueDate: r.due_date,
      project: { id: r.project_id, key: r.project_key, name: r.project_name },
      assignees: r.assignees,
    },
    daysOverdue: r.days_overdue,
    canDismiss: r.can_dismiss,
  }));
  return { items, count: items.length };
}

/** Hides one alert for the signed-in user only. Only people assigned to the task may do it. */
export async function dismissAlert(user, taskId, now = new Date()) {
  const params = [taskId, user.id];
  const visible = projectVisibility(user, 'p', params);
  const { rows } = await pool.query(
    `SELECT t.status, t.due_date, t.due_date_revision,
            EXISTS (SELECT 1 FROM task_assignees a WHERE a.task_id = t.id AND a.user_id = $2) AS assigned
     FROM tasks t JOIN projects p ON p.id = t.project_id
     WHERE t.id = $1 AND t.deleted_at IS NULL AND ${visible}`,
    params,
  );
  const task = rows[0];
  if (!task) throw notFound('Task not found.');
  if (!task.assigned) throw new AppError(403, ERROR_CODES.NOT_ASSIGNED, 'Only people assigned to a task can dismiss its alert.');
  if (task.status === 'done' || task.due_date === null || task.due_date >= today(now)) {
    throw new AppError(409, ERROR_CODES.NOT_OVERDUE, 'This task is not overdue, so there is no alert to dismiss.');
  }
  await pool.query(
    `INSERT INTO alert_dismissals (user_id, task_id, due_date_revision) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, task_id) DO UPDATE SET due_date_revision = EXCLUDED.due_date_revision, dismissed_at = now()`,
    [user.id, taskId, task.due_date_revision],
  );
  return { dismissed: true };
}
