import { ERROR_CODES } from '@tt/shared';
import { pool } from '../db/pool.js';
import { withTransaction } from '../db/transaction.js';
import { AppError, notFound } from '../errors.js';
import { isManager, projectVisibility } from '../policies/access.js';
import { recordEvent, userSnapshot } from './events.js';

const archivedError = () =>
  new AppError(409, ERROR_CODES.PROJECT_ARCHIVED, 'This project is archived and read-only. Restore it to make changes.');

function toProject(row) {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    owner: { id: row.owner_id, name: row.owner_name },
    archived: row.archived_at !== null,
    memberCount: row.member_count,
    openTaskCount: row.open_task_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const PROJECT_SELECT = `
  SELECT p.id, p.key, p.name, p.description, p.archived_at, p.created_at, p.updated_at,
         u.id AS owner_id, u.name AS owner_name,
         (SELECT count(*) FROM project_members m WHERE m.project_id = p.id)::int AS member_count,
         (SELECT count(*) FROM tasks t
            WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status <> 'done')::int AS open_task_count
  FROM projects p
  JOIN users u ON u.id = p.owner_id`;

/** Projects the user may see. Archived ones only when includeArchived is set. */
export async function listProjects(user, { includeArchived = false } = {}) {
  const params = [];
  const visible = projectVisibility(user, 'p', params);
  const { rows } = await pool.query(
    `${PROJECT_SELECT}
     WHERE ${visible} ${includeArchived ? '' : 'AND p.archived_at IS NULL'}
     ORDER BY p.key`,
    params,
  );
  return rows.map(toProject);
}

/** One project, or 404 if it does not exist or the user can't see it (the two look identical). */
export async function getProject(user, projectId, db = pool) {
  const params = [projectId];
  const visible = projectVisibility(user, 'p', params);
  const { rows } = await db.query(`${PROJECT_SELECT} WHERE p.id = $1 AND ${visible}`, params);
  if (rows.length === 0) throw notFound('Project not found.');
  return toProject(rows[0]);
}

/** Members of a visible project. Email addresses are only shown to managers. */
export async function listMembers(user, projectId) {
  await getProject(user, projectId);
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, (u.id = p.owner_id) AS is_owner
     FROM project_members m
     JOIN users u ON u.id = m.user_id
     JOIN projects p ON p.id = m.project_id
     WHERE m.project_id = $1
     ORDER BY u.name, u.id`,
    [projectId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    role: r.role,
    isOwner: r.is_owner,
    ...(isManager(user) && { email: r.email }),
  }));
}

async function assertUserExists(db, userId, path) {
  const { rowCount } = await db.query('SELECT 1 FROM users WHERE id = $1', [userId]);
  if (rowCount === 0) {
    throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, 'Some fields are invalid.', [{ path, message: 'No such user' }]);
  }
}

function translateDuplicateKey(err) {
  if (err.code === '23505' && err.constraint === 'projects_key_key') {
    return new AppError(409, ERROR_CODES.DUPLICATE_KEY, 'Another project already uses that key.', [
      { path: 'key', message: 'Already in use' },
    ]);
  }
  return err;
}

export async function createProject(actor, { key, name, description, ownerId }) {
  try {
    const id = await withTransaction(async (tx) => {
      await assertUserExists(tx, ownerId, 'ownerId');
      const { rows } = await tx.query(
        'INSERT INTO projects (key, name, description, owner_id) VALUES ($1, $2, $3, $4) RETURNING id',
        [key, name, description, ownerId],
      );
      // The owner is always a member (so they can be assigned tasks).
      await tx.query('INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)', [
        rows[0].id,
        ownerId,
        actor.id,
      ]);
      return rows[0].id;
    });
    return await getProject(actor, id);
  } catch (err) {
    throw translateDuplicateKey(err);
  }
}

/** Locks the project row for the rest of the transaction and refuses if it is archived. */
async function lockActiveProject(tx, projectId) {
  const { rows } = await tx.query('SELECT id, owner_id, archived_at FROM projects WHERE id = $1 FOR UPDATE', [projectId]);
  if (rows.length === 0) throw notFound('Project not found.');
  if (rows[0].archived_at !== null) throw archivedError();
  return rows[0];
}

export async function updateProject(actor, projectId, changes) {
  try {
    await withTransaction(async (tx) => {
      const current = await lockActiveProject(tx, projectId);
      if (changes.ownerId !== undefined) await assertUserExists(tx, changes.ownerId, 'ownerId');

      const columns = { key: changes.key, name: changes.name, description: changes.description, owner_id: changes.ownerId };
      const entries = Object.entries(columns).filter(([, value]) => value !== undefined);
      if (entries.length > 0) {
        const sets = entries.map(([column], i) => `${column} = $${i + 2}`);
        await tx.query(`UPDATE projects SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [
          projectId,
          ...entries.map(([, value]) => value),
        ]);
      }
      // A new owner is added as a member automatically.
      if (changes.ownerId !== undefined && changes.ownerId !== current.owner_id) {
        await tx.query(
          `INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [projectId, changes.ownerId, actor.id],
        );
      }
    });
  } catch (err) {
    throw translateDuplicateKey(err);
  }
  return getProject(actor, projectId);
}

async function setArchived(actor, projectId, archive) {
  await withTransaction(async (tx) => {
    const { rows } = await tx.query('SELECT archived_at FROM projects WHERE id = $1 FOR UPDATE', [projectId]);
    if (rows.length === 0) throw notFound('Project not found.');
    const isArchived = rows[0].archived_at !== null;
    if (archive === isArchived) {
      throw new AppError(
        409,
        ERROR_CODES.PROJECT_ARCHIVED,
        archive ? 'This project is already archived.' : 'This project is not archived.',
      );
    }
    await tx.query(
      archive
        ? 'UPDATE projects SET archived_at = now(), archived_by = $2, updated_at = now() WHERE id = $1'
        : 'UPDATE projects SET archived_at = NULL, archived_by = NULL, updated_at = now() WHERE id = $1',
      archive ? [projectId, actor.id] : [projectId],
    );
  });
  return getProject(actor, projectId);
}
export const archiveProject = (actor, projectId) => setArchived(actor, projectId, true);
export const restoreProject = (actor, projectId) => setArchived(actor, projectId, false);

/** Adds a member. Adding someone who is already a member succeeds and changes nothing. */
export async function addMember(actor, projectId, userId) {
  return withTransaction(async (tx) => {
    await lockActiveProject(tx, projectId);
    const { rowCount: userExists } = await tx.query('SELECT 1 FROM users WHERE id = $1', [userId]);
    if (userExists === 0) throw notFound('User not found.');
    const { rowCount } = await tx.query(
      `INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [projectId, userId, actor.id],
    );
    return { added: rowCount === 1 };
  });
}

/**
 * Removes a member. Their assignments in this project are removed first, each recorded in the
 * task's history, all in one transaction. The project owner can't be removed.
 */
export async function removeMember(actor, projectId, userId) {
  return withTransaction(async (tx) => {
    const project = await lockActiveProject(tx, projectId);
    if (project.owner_id === userId) {
      throw new AppError(
        409,
        ERROR_CODES.OWNER_MUST_REMAIN_MEMBER,
        'The project owner cannot be removed. Change the owner first.',
      );
    }

    const { rows: member } = await tx.query(
      'SELECT u.name FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = $1 AND m.user_id = $2',
      [projectId, userId],
    );
    if (member.length === 0) throw notFound('That user is not a member of this project.');

    // Lock the person's assignments so none can be added while we clear them.
    const { rows: assignments } = await tx.query(
      `SELECT a.task_id, (t.deleted_at IS NULL) AS active
       FROM task_assignees a JOIN tasks t ON t.id = a.task_id
       WHERE a.project_id = $1 AND a.user_id = $2
       FOR UPDATE OF a`,
      [projectId, userId],
    );
    await tx.query('DELETE FROM task_assignees WHERE project_id = $1 AND user_id = $2', [projectId, userId]);
    for (const row of assignments.filter((a) => a.active)) {
      await recordEvent(tx, {
        taskId: row.task_id,
        actorId: actor.id,
        type: 'unassigned',
        oldValue: userSnapshot({ id: userId, name: member[0].name }),
        newValue: { reason: 'removed_from_project' },
      });
    }

    await tx.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [projectId, userId]);
    return { unassignedTaskCount: assignments.filter((a) => a.active).length };
  });
}
