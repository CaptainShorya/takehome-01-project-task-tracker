import { ERROR_CODES, STATUS_LABELS, evaluateTransition, legalTargets } from '@tt/shared';
import { pool } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { AppError, notFound } from '../errors.js';
import { projectVisibility } from '../policies/access.js';
import { recordEvent, taskSnapshot, userSnapshot } from './events.js';

const archivedError = () =>
  new AppError(409, ERROR_CODES.PROJECT_ARCHIVED, 'This project is archived and read-only. Restore it to make changes.');

const refOf = (row) => `${row.project_key}-${row.number}`;

/**
 * Loads one task the user may see, or throws 404 (a task in someone else's project looks the
 * same as a task that does not exist). With lock: true the row is locked until the transaction ends.
 */
async function getTaskRow(db, user, taskId, { lock = false } = {}) {
  const params = [taskId];
  const visible = projectVisibility(user, 'p', params);
  const { rows } = await db.query(
    `SELECT t.*, p.key AS project_key, p.name AS project_name, p.archived_at AS project_archived_at
     FROM tasks t JOIN projects p ON p.id = t.project_id
     WHERE t.id = $1 AND t.deleted_at IS NULL AND ${visible}
     ${lock ? 'FOR UPDATE OF t' : ''}`,
    params,
  );
  if (rows.length === 0) throw notFound('Task not found.');
  return rows[0];
}

/**
 * The moves the UI may offer, from the same state machine the server enforces. A move that is legal
 * but currently refused (Done while blockers are unfinished, or an archived project) is listed as
 * disabled with the reason, so the UI can show why instead of hiding it.
 */
function allowedTransitions(row, unfinishedBlockers) {
  const archived = row.project_archived_at !== null;
  return legalTargets(row.status, row.blocked_from).map((to) => {
    if (archived) return { to, enabled: false, reason: 'This project is archived and read-only.' };
    if (to === 'done' && unfinishedBlockers.length > 0) {
      return { to, enabled: false, reason: blockersMessage(row, unfinishedBlockers) };
    }
    return { to, enabled: true };
  });
}

const blockersMessage = (row, list) =>
  `Can't complete ${refOf(row)}: it's blocked by unfinished ${list.length === 1 ? 'task' : 'tasks'} ` +
  list.map((b) => `${b.ref} '${b.title}' (${STATUS_LABELS[b.status]})`).join(', ') + '.';

/** The full task as the API returns it. */
async function toTaskDto(db, row) {
  const [assignees, blockers, blocking] = await Promise.all([
    db.query(
      `SELECT u.id, u.name FROM task_assignees a JOIN users u ON u.id = a.user_id
       WHERE a.task_id = $1 ORDER BY u.name, u.id`,
      [row.id],
    ),
    db.query(
      `SELECT b.id, b.number, b.title, b.status, p.key
       FROM task_dependencies d JOIN tasks b ON b.id = d.blocker_task_id JOIN projects p ON p.id = b.project_id
       WHERE d.task_id = $1 AND b.deleted_at IS NULL ORDER BY b.number`,
      [row.id],
    ),
    db.query(
      `SELECT b.id, b.number, b.title, b.status, p.key
       FROM task_dependencies d JOIN tasks b ON b.id = d.task_id JOIN projects p ON p.id = b.project_id
       WHERE d.blocker_task_id = $1 AND b.deleted_at IS NULL ORDER BY b.number`,
      [row.id],
    ),
  ]);
  const brief = (r) => ({ id: r.id, ref: `${r.key}-${r.number}`, title: r.title, status: r.status });
  const blockerList = blockers.rows.map(brief);
  const unfinished = blockerList.filter((b) => b.status !== 'done');
  return {
    id: row.id,
    ref: refOf(row),
    number: row.number,
    project: { id: row.project_id, key: row.project_key, name: row.project_name, archived: row.project_archived_at !== null },
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    blockedFrom: row.blocked_from,
    dueDate: row.due_date,
    assignees: assignees.rows,
    blockers: blockerList,
    allowedTransitions: allowedTransitions(row, unfinished),
    blocking: blocking.rows.map(brief),
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getTask(user, taskId) {
  return toTaskDto(pool, await getTaskRow(pool, user, taskId));
}

/**
 * A page of the tasks the user may see, most recently active first.
 * (Search, status/assignee filters and sorting arrive in session 4.)
 */
export async function listTasks(user, { projectIds = [], includeArchived = false, page = 1, pageSize = 25 } = {}) {
  const params = [];
  const visible = projectVisibility(user, 'p', params);
  const conditions = ['t.deleted_at IS NULL', visible];
  if (!includeArchived) conditions.push('p.archived_at IS NULL');
  if (projectIds.length > 0) {
    params.push(projectIds);
    conditions.push(`t.project_id = ANY($${params.length}::uuid[])`);
  }
  const where = conditions.join(' AND ');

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
     ORDER BY t.updated_at DESC, t.id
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

/** Any user who can see an active project may create a task in it. New tasks start in Backlog. */
export async function createTask(actor, projectId, { title, description, priority, dueDate }) {
  const taskId = await withTransaction(async (tx) => {
    const params = [projectId];
    const visible = projectVisibility(actor, 'p', params);
    const { rows: found } = await tx.query(`SELECT p.id, p.archived_at FROM projects p WHERE p.id = $1 AND ${visible}`, params);
    if (found.length === 0) throw notFound('Project not found.');
    if (found[0].archived_at !== null) throw archivedError();

    // Allocate the next number. The row lock makes two simultaneous creates take turns.
    const { rows: numbered } = await tx.query(
      `UPDATE projects SET next_task_number = next_task_number + 1 WHERE id = $1
       RETURNING key, next_task_number - 1 AS n`,
      [projectId],
    );
    const { rows } = await tx.query(
      `INSERT INTO tasks (project_id, number, title, description, priority, due_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [projectId, numbered[0].n, title, description, priority, dueDate, actor.id],
    );
    await recordEvent(tx, {
      taskId: rows[0].id,
      actorId: actor.id,
      type: 'created',
      newValue: { ref: `${numbered[0].key}-${numbered[0].n}`, title, description, priority, dueDate },
    });
    return rows[0].id;
  });
  return getTask(actor, taskId);
}

const EDITABLE = [
  { input: 'title', column: 'title', field: 'title' },
  { input: 'description', column: 'description', field: 'description' },
  { input: 'priority', column: 'priority', field: 'priority' },
  { input: 'dueDate', column: 'due_date', field: 'due_date' },
];

/** Edits title, description, priority and due date. Only fields that really changed are recorded. */
export async function updateTask(actor, taskId, changes) {
  await withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true });
    if (row.project_archived_at !== null) throw archivedError();

    const changed = EDITABLE.filter(({ input, column }) => changes[input] !== undefined && changes[input] !== row[column]);
    if (changed.length === 0) return; // nothing changed: no event, updated_at stays as it was

    const sets = changed.map(({ column }, i) => `${column} = $${i + 2}`);
    if (changed.some((c) => c.input === 'dueDate')) sets.push('due_date_revision = due_date_revision + 1');
    await tx.query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = $1`, [taskId, ...changed.map((c) => changes[c.input])]);

    for (const { input, column, field } of changed) {
      await recordEvent(tx, {
        taskId,
        actorId: actor.id,
        type: 'field_changed',
        field,
        oldValue: row[column],
        newValue: changes[input],
      });
    }
  });
  return getTask(actor, taskId);
}

/**
 * Soft delete (managers only, enforced by the route): the task disappears from every view but its
 * history stays. Tasks it was blocking are freed, and each of them records that in its own timeline.
 */
export async function deleteTask(actor, taskId) {
  await withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true });
    if (row.project_archived_at !== null) throw archivedError();
    const snapshot = taskSnapshot({ id: row.id, ref: refOf(row), title: row.title });

    await tx.query('UPDATE tasks SET deleted_at = now(), deleted_by = $2 WHERE id = $1', [taskId, actor.id]);

    const { rows: blocked } = await tx.query(
      'SELECT task_id FROM task_dependencies WHERE blocker_task_id = $1 ORDER BY task_id FOR UPDATE',
      [taskId],
    );
    await tx.query('DELETE FROM task_dependencies WHERE task_id = $1 OR blocker_task_id = $1', [taskId]);
    for (const { task_id } of blocked) {
      await recordEvent(tx, {
        taskId: task_id,
        actorId: actor.id,
        type: 'blocker_removed',
        oldValue: snapshot,
        newValue: { reason: 'task_deleted' },
      });
    }

    await recordEvent(tx, { taskId, actorId: actor.id, type: 'deleted', oldValue: snapshot });
  });
}

const toEvent = (r) => ({
  id: String(r.id),
  type: r.type,
  field: r.field,
  oldValue: r.old_value,
  newValue: r.new_value,
  body: r.body,
  createdAt: r.created_at,
  actor: { id: r.actor_id, name: r.actor_name },
});

/** The task's history, oldest first. */
export async function getTimeline(user, taskId) {
  await getTaskRow(pool, user, taskId);
  const { rows } = await pool.query(
    `SELECT e.id, e.type, e.field, e.old_value, e.new_value, e.body, e.created_at, e.actor_id, u.name AS actor_name
     FROM task_events e JOIN users u ON u.id = e.actor_id
     WHERE e.task_id = $1 ORDER BY e.id`,
    [taskId],
  );
  return rows.map(toEvent);
}

/** Anyone who can see the task can comment. A comment is just another timeline entry. */
export async function addComment(actor, taskId, body) {
  return withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true });
    if (row.project_archived_at !== null) throw archivedError();
    const { id } = await recordEvent(tx, { taskId, actorId: actor.id, type: 'comment', body });
    const { rows } = await tx.query(
      `SELECT e.id, e.type, e.field, e.old_value, e.new_value, e.body, e.created_at, e.actor_id, u.name AS actor_name
       FROM task_events e JOIN users u ON u.id = e.actor_id WHERE e.id = $1`,
      [id],
    );
    return toEvent(rows[0]);
  });
}

/** Moves a task along the lifecycle (docs/spec.md section 8.3). Illegal moves are refused with the reason. */
export async function transitionTask(actor, taskId, to) {
  await withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true }); // two moves at once take turns here
    if (row.project_archived_at !== null) throw archivedError();

    const result = evaluateTransition(row.status, row.blocked_from, to);
    if (!result.legal) {
      throw new AppError(409, result.code, result.message, { legalTargets: result.legalTargets });
    }

    if (result.action === 'complete') {
      // FOR SHARE: a blocker can't be reopened between this check and our commit.
      const { rows: open } = await tx.query(
        `SELECT t.id, t.number, t.title, t.status, p.key
         FROM task_dependencies d JOIN tasks t ON t.id = d.blocker_task_id JOIN projects p ON p.id = t.project_id
         WHERE d.task_id = $1 AND t.deleted_at IS NULL AND t.status <> 'done'
         ORDER BY t.number
         FOR SHARE OF t`,
        [taskId],
      );
      if (open.length > 0) {
        const list = open.map((b) => ({ id: b.id, ref: `${b.key}-${b.number}`, title: b.title, status: b.status }));
        throw new AppError(409, ERROR_CODES.BLOCKERS_UNFINISHED, blockersMessage(row, list), { blockers: list });
      }
    }

    const blockedFrom = result.action === 'block' ? row.status : null;
    const completedAt = result.action === 'complete' ? 'now()' : result.action === 'reopen' ? 'NULL' : 'completed_at';
    await tx.query(
      `UPDATE tasks SET status = $2, blocked_from = $3, completed_at = ${completedAt} WHERE id = $1`,
      [taskId, to, blockedFrom],
    );
    await recordEvent(tx, { taskId, actorId: actor.id, type: 'status_changed', oldValue: row.status, newValue: to });
  });
  return getTask(actor, taskId);
}

/** Assign a project member to a task. Already assigned: nothing changes and nothing is recorded. */
export async function assignUser(actor, taskId, userId) {
  const changed = await withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true });
    if (row.project_archived_at !== null) throw archivedError();

    const { rows: member } = await tx.query(
      `SELECT u.id, u.name FROM project_members m JOIN users u ON u.id = m.user_id
       WHERE m.project_id = $1 AND m.user_id = $2`,
      [row.project_id, userId],
    );
    if (member.length === 0) {
      throw new AppError(409, ERROR_CODES.NOT_A_PROJECT_MEMBER, 'Only members of this project can be assigned to its tasks.');
    }
    const { rowCount } = await tx.query(
      `INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [taskId, userId, row.project_id, actor.id],
    );
    if (rowCount === 0) return false;
    await recordEvent(tx, { taskId, actorId: actor.id, type: 'assigned', newValue: userSnapshot(member[0]) });
    return true;
  });
  return { task: await getTask(actor, taskId), changed };
}

/** Remove an assignee. Not assigned: nothing changes. */
export async function unassignUser(actor, taskId, userId) {
  const changed = await withTransaction(async (tx) => {
    const row = await getTaskRow(tx, actor, taskId, { lock: true });
    if (row.project_archived_at !== null) throw archivedError();

    const { rows } = await tx.query(
      `DELETE FROM task_assignees a USING users u
       WHERE a.task_id = $1 AND a.user_id = $2 AND u.id = a.user_id RETURNING u.id, u.name`,
      [taskId, userId],
    );
    if (rows.length === 0) return false;
    await recordEvent(tx, { taskId, actorId: actor.id, type: 'unassigned', oldValue: userSnapshot(rows[0]) });
    return true;
  });
  return { task: await getTask(actor, taskId), changed };
}

/**
 * Locks the project (so two dependency edits in one project take turns, which is what makes the
 * cycle check safe), then locks the task. Returns the locked task row.
 */
async function lockForDependencyChange(tx, actor, taskId) {
  const visible = await getTaskRow(tx, actor, taskId);
  await tx.query('SELECT id FROM projects WHERE id = $1 FOR UPDATE', [visible.project_id]);
  const row = await getTaskRow(tx, actor, taskId, { lock: true });
  if (row.project_archived_at !== null) throw archivedError();
  return row;
}

/** "blockerId blocks taskId". Rules: not itself, same project, no cycle (docs/spec.md section 8.10). */
export async function addBlocker(actor, taskId, blockerId) {
  const changed = await withTransaction(async (tx) => {
    if (taskId === blockerId) {
      throw new AppError(400, ERROR_CODES.SELF_DEPENDENCY, 'A task can not block itself.');
    }
    const row = await lockForDependencyChange(tx, actor, taskId);
    const blocker = await getTaskRow(tx, actor, blockerId); // 404 if missing, deleted or not visible
    if (blocker.project_id !== row.project_id) {
      throw new AppError(400, ERROR_CODES.CROSS_PROJECT_DEPENDENCY, 'A blocker must be a task in the same project.');
    }

    const { rows: existing } = await tx.query(
      'SELECT 1 FROM task_dependencies WHERE task_id = $1 AND blocker_task_id = $2',
      [taskId, blockerId],
    );
    if (existing.length > 0) return false;

    // Adding "blocker blocks task" makes a loop exactly when task is already (indirectly) blocking blocker.
    const { rows: cycle } = await tx.query(
      `WITH RECURSIVE chain(id) AS (
         SELECT blocker_task_id FROM task_dependencies WHERE task_id = $2
         UNION
         SELECT d.blocker_task_id FROM task_dependencies d JOIN chain c ON d.task_id = c.id
       )
       SELECT EXISTS (SELECT 1 FROM chain WHERE id = $1) AS creates_cycle`,
      [taskId, blockerId],
    );
    if (cycle[0].creates_cycle) {
      throw new AppError(
        409,
        ERROR_CODES.DEPENDENCY_CYCLE,
        `Can't make ${refOf(blocker)} block ${refOf(row)}: ${refOf(row)} already blocks ${refOf(blocker)}, directly or through other tasks.`,
      );
    }

    await tx.query(
      'INSERT INTO task_dependencies (task_id, blocker_task_id, project_id, created_by) VALUES ($1, $2, $3, $4)',
      [taskId, blockerId, row.project_id, actor.id],
    );
    await recordEvent(tx, {
      taskId,
      actorId: actor.id,
      type: 'blocker_added',
      newValue: taskSnapshot({ id: blocker.id, ref: refOf(blocker), title: blocker.title }),
    });
    return true;
  });
  return { task: await getTask(actor, taskId), changed };
}

export async function removeBlocker(actor, taskId, blockerId) {
  const changed = await withTransaction(async (tx) => {
    const row = await lockForDependencyChange(tx, actor, taskId);
    const { rows } = await tx.query(
      `DELETE FROM task_dependencies d USING tasks b JOIN projects p ON p.id = b.project_id
       WHERE d.task_id = $1 AND d.blocker_task_id = $2 AND b.id = d.blocker_task_id
       RETURNING b.id, b.number, b.title, p.key`,
      [row.id, blockerId],
    );
    if (rows.length === 0) return false;
    const b = rows[0];
    await recordEvent(tx, {
      taskId,
      actorId: actor.id,
      type: 'blocker_removed',
      oldValue: taskSnapshot({ id: b.id, ref: `${b.key}-${b.number}`, title: b.title }),
    });
    return true;
  });
  return { task: await getTask(actor, taskId), changed };
}
