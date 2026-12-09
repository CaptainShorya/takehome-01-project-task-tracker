// Finding tasks: search, filters, sorting and paging, all done in SQL. One function builds the WHERE
// clause, and the list, its total count and the CSV export all use it, so they can never disagree.
import { STATUS_LABELS, PRIORITY_LABELS } from '@tt/shared';
import { config } from '../config.js';
import { today } from '../clock.js';
import { pool } from '../db/pool.js';
import { projectVisibility } from '../policies/access.js';

export const EXPORT_LIMIT = 10_000;

// Sort fields come from this whitelist (the request is validated against the same names),
// never from user text. Every ordering ends with t.id so pages are stable.
const ORDER_BY = {
  dueDate: (dir) => `t.due_date ${dir} NULLS LAST`, // tasks without a due date go last either way
  priority: (dir) => `t.priority ${dir}`, // the database enum is declared low -> urgent
  updatedAt: (dir) => `t.updated_at ${dir}`,
};

/** Makes % _ and \ in what the user typed match themselves instead of acting as wildcards. */
const escapeLike = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Returns { where, params } for the tasks `user` may see that match `filters`. */
export function buildWhere(user, filters) {
  const params = [];
  const conditions = ['t.deleted_at IS NULL', projectVisibility(user, 'p', params)];
  const add = (value) => params.push(value) && `$${params.length}`;

  if (!filters.includeArchived) conditions.push('p.archived_at IS NULL');
  if (filters.q) {
    const p = add(`%${escapeLike(filters.q)}%`);
    conditions.push(`(t.title ILIKE ${p} OR t.description ILIKE ${p})`);
  }
  if (filters.projectId?.length) conditions.push(`t.project_id = ANY(${add(filters.projectId)}::uuid[])`);
  if (filters.status?.length) conditions.push(`t.status = ANY(${add(filters.status)}::task_status[])`);
  if (filters.priority?.length) conditions.push(`t.priority = ANY(${add(filters.priority)}::task_priority[])`);
  if (filters.assignee === 'none') {
    conditions.push('NOT EXISTS (SELECT 1 FROM task_assignees fa WHERE fa.task_id = t.id)');
  } else if (filters.assignee) {
    const who = filters.assignee === 'me' ? user.id : filters.assignee;
    conditions.push(`EXISTS (SELECT 1 FROM task_assignees fa WHERE fa.task_id = t.id AND fa.user_id = ${add(who)})`);
  }
  if (filters.overdue) conditions.push(`(t.due_date < ${add(today())}::date AND t.status <> 'done')`);
  if (filters.dueFrom) conditions.push(`t.due_date >= ${add(filters.dueFrom)}::date`);
  if (filters.dueTo) conditions.push(`t.due_date <= ${add(filters.dueTo)}::date`);
  if (filters.completedFrom) {
    // Midnight of that date in the company's timezone, same rule the dashboard uses.
    conditions.push(`t.completed_at >= (${add(filters.completedFrom)}::date::timestamp AT TIME ZONE ${add(config.appTimezone)})`);
  }
  if (filters.completedTo) {
    // Up to the end of that date, i.e. before midnight at the start of the next one.
    conditions.push(`t.completed_at < ((${add(filters.completedTo)}::date + 1)::timestamp AT TIME ZONE ${add(config.appTimezone)})`);
  }

  return { where: conditions.join(' AND '), params };
}

const orderClause = ({ sort = 'updatedAt', order }) =>
  `${ORDER_BY[sort](order === 'asc' ? 'ASC' : 'DESC')}, t.id`;

const refOf = (row) => `${row.project_key}-${row.number}`;

/** One page of matching tasks, plus the total number of matches. */
export async function listTasks(user, filters = {}) {
  const { page = 1, pageSize = 25 } = filters;
  const { where, params } = buildWhere(user, filters);

  const { rows: counted } = await pool.query(
    `SELECT count(*)::int AS total FROM tasks t JOIN projects p ON p.id = t.project_id WHERE ${where}`,
    params,
  );

  params.push(pageSize, (page - 1) * pageSize);
  const { rows } = await pool.query(
    `SELECT t.id, t.number, t.title, t.status, t.priority, t.due_date, t.updated_at,
            p.id AS project_id, p.key AS project_key, p.name AS project_name, p.archived_at AS project_archived_at,
            COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name) ORDER BY u.name, u.id)
                      FROM task_assignees a JOIN users u ON u.id = a.user_id WHERE a.task_id = t.id), '[]') AS assignees
     FROM tasks t JOIN projects p ON p.id = t.project_id
     WHERE ${where}
     ORDER BY ${orderClause(filters)}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  return {
    items: rows.map((r) => ({
      id: r.id,
      ref: refOf(r),
      title: r.title,
      status: r.status,
      priority: r.priority,
      dueDate: r.due_date,
      updatedAt: r.updated_at,
      project: { id: r.project_id, key: r.project_key, name: r.project_name, archived: r.project_archived_at !== null },
      assignees: r.assignees,
    })),
    total: counted[0].total,
    page,
    pageSize,
  };
}

export const CSV_HEADER = ['Ref', 'Project', 'Title', 'Status', 'Priority', 'Due date', 'Overdue', 'Assignees', 'Blocked by', 'Created', 'Updated', 'Completed'];

/**
 * Every task matching the filters (not just one page), in the same order as the list, as rows of
 * cells for the CSV file. At most EXPORT_LIMIT rows; `truncated` says whether there were more.
 */
export async function exportRows(user, filters = {}) {
  const { where, params } = buildWhere(user, filters);
  const todayDate = today();
  params.push(EXPORT_LIMIT + 1);
  const { rows } = await pool.query(
    `SELECT t.number, t.title, t.status, t.priority, t.due_date, t.created_at, t.updated_at, t.completed_at,
            p.key AS project_key, p.name AS project_name,
            COALESCE((SELECT string_agg(u.name, '; ' ORDER BY u.name, u.id)
                      FROM task_assignees a JOIN users u ON u.id = a.user_id WHERE a.task_id = t.id), '') AS assignees,
            COALESCE((SELECT string_agg(bp.key || '-' || b.number, '; ' ORDER BY bp.key, b.number)
                      FROM task_dependencies d JOIN tasks b ON b.id = d.blocker_task_id AND b.deleted_at IS NULL
                      JOIN projects bp ON bp.id = b.project_id WHERE d.task_id = t.id), '') AS blocked_by
     FROM tasks t JOIN projects p ON p.id = t.project_id
     WHERE ${where}
     ORDER BY ${orderClause(filters)}
     LIMIT $${params.length}`,
    params,
  );
  const truncated = rows.length > EXPORT_LIMIT;
  const iso = (d) => (d ? d.toISOString() : '');
  return {
    truncated,
    rows: rows.slice(0, EXPORT_LIMIT).map((r) => [
      refOf(r),
      r.project_name,
      r.title,
      STATUS_LABELS[r.status],
      PRIORITY_LABELS[r.priority],
      r.due_date ?? '',
      r.due_date !== null && r.due_date < todayDate && r.status !== 'done' ? 'Yes' : 'No',
      r.assignees,
      r.blocked_by,
      iso(r.created_at),
      iso(r.updated_at),
      iso(r.completed_at),
    ]),
  };
}
