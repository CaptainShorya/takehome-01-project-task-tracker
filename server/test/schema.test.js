// Checks the rules the database enforces by itself (docs/spec.md §9.4), using raw SQL that
// bypasses the application entirely.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { pool, query } from '../src/db/pool.js';
import { createProject, createTask, createUser } from './helpers.js';

afterAll(() => pool.end());

let manager;
let project;
let task;
beforeAll(async () => {
  manager = await createUser({ role: 'manager' });
  project = await createProject({ ownerId: manager.id });
  task = await createTask({ projectId: project.id, createdBy: manager.id });
});

describe('T-081 task history is append-only', () => {
  let eventId;
  beforeAll(async () => {
    const { rows } = await query(
      `INSERT INTO task_events (task_id, actor_id, type, body) VALUES ($1, $2, 'comment', 'original') RETURNING id`,
      [task.id, manager.id],
    );
    eventId = rows[0].id;
  });

  test('UPDATE is refused', async () => {
    await expect(query(`UPDATE task_events SET body = 'rewritten' WHERE id = $1`, [eventId])).rejects.toThrow(
      /append-only: UPDATE/,
    );
  });

  test('DELETE is refused', async () => {
    await expect(query('DELETE FROM task_events WHERE id = $1', [eventId])).rejects.toThrow(/append-only: DELETE/);
  });

  test('TRUNCATE is refused', async () => {
    await expect(query('TRUNCATE task_events')).rejects.toThrow(/append-only: TRUNCATE/);
  });

  test('a task with history cannot be hard-deleted', async () => {
    await expect(query('DELETE FROM tasks WHERE id = $1', [task.id])).rejects.toThrow(/foreign key/);
  });
});

describe('task state consistency', () => {
  test('Blocked requires blocked_from, and only Blocked may have it', async () => {
    await expect(query(`UPDATE tasks SET status = 'blocked' WHERE id = $1`, [task.id])).rejects.toThrow(/check constraint/);
    await expect(query(`UPDATE tasks SET blocked_from = 'in_progress' WHERE id = $1`, [task.id])).rejects.toThrow(
      /check constraint/,
    );
  });

  test('Done requires completed_at', async () => {
    await expect(query(`UPDATE tasks SET status = 'done' WHERE id = $1`, [task.id])).rejects.toThrow(/check constraint/);
  });
});

describe('assignment and dependency rules', () => {
  test('only project members can be assigned (composite foreign key)', async () => {
    const outsider = await createUser();
    await expect(
      query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)', [
        task.id,
        outsider.id,
        project.id,
        manager.id,
      ]),
    ).rejects.toThrow(/foreign key/);

    await query('INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)', [project.id, outsider.id]);
    await query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)', [
      task.id,
      outsider.id,
      project.id,
      manager.id,
    ]);
  });

  test('a task cannot block itself', async () => {
    await expect(
      query('INSERT INTO task_dependencies (task_id, blocker_task_id, project_id, created_by) VALUES ($1, $1, $2, $3)', [
        task.id,
        project.id,
        manager.id,
      ]),
    ).rejects.toThrow(/check constraint/);
  });

  test('a blocker from another project is impossible', async () => {
    const otherProject = await createProject({ ownerId: manager.id });
    const foreignTask = await createTask({ projectId: otherProject.id, createdBy: manager.id });
    await expect(
      query('INSERT INTO task_dependencies (task_id, blocker_task_id, project_id, created_by) VALUES ($1, $2, $3, $4)', [
        task.id,
        foreignTask.id,
        project.id,
        manager.id,
      ]),
    ).rejects.toThrow(/foreign key/);
  });

  test('emails must be stored lowercase, which keeps UNIQUE case-insensitive', async () => {
    await expect(
      query(`INSERT INTO users (email, name, password_hash) VALUES ('Mixed@Example.test', 'x', 'x')`),
    ).rejects.toThrow(/check constraint/);
  });

  test('project keys must be short uppercase codes', async () => {
    await expect(
      query(`INSERT INTO projects (key, name, owner_id) VALUES ('acme', 'x', $1)`, [manager.id]),
    ).rejects.toThrow(/check constraint/);
  });
});
