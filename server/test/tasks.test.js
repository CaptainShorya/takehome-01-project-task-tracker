import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { addMember, createProject, createUser, signIn } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

/** A project with a manager (owner), a member, and an outsider who is not in the project. */
async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const member = await createUser({ name: 'Member' });
  const outsider = await createUser({ name: 'Outsider' });
  const project = await createProject({ ownerId: manager.id });
  await addMember(project.id, manager.id);
  await addMember(project.id, member.id);
  return {
    project,
    manager,
    member,
    outsider,
    m: await signIn(app, manager),
    mem: await signIn(app, member),
    out: await signIn(app, outsider),
  };
}

const create = (agent, project, body = {}) => agent.post(`/api/projects/${project.id}/tasks`).send({ title: 'A task', ...body });
const eventsOf = async (taskId) => (await query('SELECT * FROM task_events WHERE task_id = $1 ORDER BY id', [taskId])).rows;

describe('creating tasks', () => {
  test('a task starts in Backlog with a KEY-n reference and a "created" history entry', async () => {
    const { project, m } = await setup();
    const res = await create(m, project, { title: '  Write spec  ', priority: 'high', dueDate: '2026-12-20' });
    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({
      ref: `${project.key}-1`,
      title: 'Write spec', // trimmed
      status: 'backlog',
      priority: 'high',
      dueDate: '2026-12-20',
      blockers: [],
      assignees: [],
    });
    const events = await eventsOf(res.body.task.id);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('created');
  });

  test('numbers count up per project and are never duplicated, even when created at the same time', async () => {
    const { project, m } = await setup();
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => create(m, project, { title: `Task ${i}` })));
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(results.map((r) => r.body.task.number).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  test('a member of the project may create a task; defaults are medium priority and no due date', async () => {
    const { project, mem } = await setup();
    const res = await create(mem, project);
    expect(res.status).toBe(201);
    expect(res.body.task.priority).toBe('medium');
    expect(res.body.task.dueDate).toBeNull();
  });

  test('validation: blank title, bad priority, impossible date, too-long title', async () => {
    const { project, m } = await setup();
    expect((await create(m, project, { title: '   ' })).status).toBe(400);
    expect((await create(m, project, { priority: 'huge' })).status).toBe(400);
    expect((await create(m, project, { dueDate: '2026-02-30' })).status).toBe(400);
    expect((await create(m, project, { title: 'x'.repeat(201) })).status).toBe(400);
    const bad = await create(m, project, { title: '' });
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
    expect(bad.body.error.details[0].path).toBe('title');
  });

  test('past due dates are allowed', async () => {
    const { project, m } = await setup();
    expect((await create(m, project, { dueDate: '2020-01-01' })).status).toBe(201);
  });

  test('an archived project refuses new tasks (409 PROJECT_ARCHIVED)', async () => {
    const { project, m } = await setup();
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const res = await create(m, project);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROJECT_ARCHIVED');
  });
});

describe('visibility', () => {
  test('T-006 a member outside the project cannot read, edit, comment on or list its tasks', async () => {
    const { project, m, out } = await setup();
    const task = (await create(m, project)).body.task;

    expect((await out.get(`/api/tasks/${task.id}`)).status).toBe(404);
    expect((await out.get(`/api/tasks/${task.id}/timeline`)).status).toBe(404);
    expect((await out.patch(`/api/tasks/${task.id}`).send({ title: 'Hijacked' })).status).toBe(404);
    expect((await out.post(`/api/tasks/${task.id}/comments`).send({ body: 'hi' })).status).toBe(404);
    expect((await out.delete(`/api/tasks/${task.id}`)).status).toBe(403); // not a manager
    expect((await create(out, project)).status).toBe(404);

    expect((await out.get('/api/tasks')).body.items.map((t) => t.id)).not.toContain(task.id);
    expect((await out.get(`/api/tasks?projectId=${project.id}`)).body.total).toBe(0);
    // The task was not changed by any of that.
    expect((await m.get(`/api/tasks/${task.id}`)).body.task.title).toBe('A task');
  });

  test('a project member sees the task in the list; a manager sees every task', async () => {
    const { project, m, mem } = await setup();
    const task = (await create(m, project)).body.task;
    expect((await mem.get(`/api/tasks?projectId=${project.id}`)).body.items.map((t) => t.id)).toContain(task.id);
    expect((await m.get('/api/tasks')).body.items.map((t) => t.id)).toContain(task.id);
  });

  test('tasks of an archived project are hidden from lists unless includeArchived is set', async () => {
    const { project, m, mem } = await setup();
    const task = (await create(m, project)).body.task;
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    expect((await mem.get('/api/tasks')).body.items.map((t) => t.id)).not.toContain(task.id);
    expect((await mem.get('/api/tasks?includeArchived=true')).body.items.map((t) => t.id)).toContain(task.id);
  });

  test('the list is paged and reports the total', async () => {
    const { project, m } = await setup();
    for (let i = 0; i < 3; i++) await create(m, project, { title: `T${i}` });
    const page = await m.get(`/api/tasks?projectId=${project.id}&pageSize=2&page=2`);
    expect(page.body).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page.body.items).toHaveLength(1);
    expect((await m.get('/api/tasks?pageSize=1000')).status).toBe(400);
  });
});

describe('editing', () => {
  test('only changed fields are recorded, with old and new values and who changed them', async () => {
    const { project, member, m, mem } = await setup();
    const task = (await create(m, project, { title: 'Old title', priority: 'low' })).body.task;

    const res = await mem.patch(`/api/tasks/${task.id}`).send({ title: 'New title', priority: 'low', dueDate: '2026-12-31' });
    expect(res.status).toBe(200);
    expect(res.body.task.title).toBe('New title');

    const events = (await eventsOf(task.id)).filter((e) => e.type === 'field_changed');
    expect(events.map((e) => e.field).sort()).toEqual(['due_date', 'title']); // priority did not change
    const title = events.find((e) => e.field === 'title');
    expect(title.old_value).toBe('Old title');
    expect(title.new_value).toBe('New title');
    expect(title.actor_id).toBe(member.id);
  });

  test('saving without changes writes no history and leaves updated_at alone', async () => {
    const { project, m } = await setup();
    const task = (await create(m, project, { title: 'Same' })).body.task;
    const before = (await m.get(`/api/tasks/${task.id}`)).body.task;
    const res = await m.patch(`/api/tasks/${task.id}`).send({ title: 'Same', priority: before.priority });
    expect(res.status).toBe(200);
    expect(res.body.task.updatedAt).toBe(before.updatedAt);
    expect(await eventsOf(task.id)).toHaveLength(1); // still just "created"
  });

  test('status cannot be changed by editing (400); changing the due date bumps its revision', async () => {
    const { project, m } = await setup();
    const task = (await create(m, project)).body.task;
    const res = await m.patch(`/api/tasks/${task.id}`).send({ status: 'done' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('status');
    expect((await m.get(`/api/tasks/${task.id}`)).body.task.status).toBe('backlog');

    await m.patch(`/api/tasks/${task.id}`).send({ dueDate: '2026-12-01' }).expect(200);
    await m.patch(`/api/tasks/${task.id}`).send({ dueDate: null }).expect(200);
    const { rows } = await query('SELECT due_date_revision FROM tasks WHERE id = $1', [task.id]);
    expect(rows[0].due_date_revision).toBe(2);
  });

  test('an archived project refuses edits (409)', async () => {
    const { project, m } = await setup();
    const task = (await create(m, project)).body.task;
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const res = await m.patch(`/api/tasks/${task.id}`).send({ title: 'Nope' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROJECT_ARCHIVED');
  });
});

describe('deleting', () => {
  test('only managers can delete; the task then disappears everywhere but its history is kept', async () => {
    const { project, m, mem } = await setup();
    const task = (await create(m, project)).body.task;

    expect((await mem.delete(`/api/tasks/${task.id}`)).status).toBe(403);
    expect((await m.get(`/api/tasks/${task.id}`)).status).toBe(200);

    expect((await m.delete(`/api/tasks/${task.id}`)).status).toBe(204);
    expect((await m.get(`/api/tasks/${task.id}`)).status).toBe(404);
    expect((await m.get(`/api/tasks/${task.id}/timeline`)).status).toBe(404);
    expect((await m.get(`/api/tasks?projectId=${project.id}`)).body.items).toHaveLength(0);

    const events = await eventsOf(task.id); // still in the database
    expect(events.map((e) => e.type)).toEqual(['created', 'deleted']);
  });

  test('deleting a blocker frees the tasks it blocked and records that on their timelines', async () => {
    const { project, m } = await setup();
    const blocker = (await create(m, project, { title: 'Blocker' })).body.task;
    const blocked = (await create(m, project, { title: 'Blocked' })).body.task;
    await query('INSERT INTO task_dependencies (task_id, blocker_task_id, project_id, created_by) VALUES ($1, $2, $3, (SELECT created_by FROM tasks WHERE id = $1))', [
      blocked.id,
      blocker.id,
      project.id,
    ]);

    await m.delete(`/api/tasks/${blocker.id}`).expect(204);
    expect((await m.get(`/api/tasks/${blocked.id}`)).body.task.blockers).toEqual([]);
    const timeline = (await m.get(`/api/tasks/${blocked.id}/timeline`)).body.items;
    expect(timeline.at(-1)).toMatchObject({ type: 'blocker_removed', newValue: { reason: 'task_deleted' } });
  });
});

describe('timeline and comments', () => {
  test('comments appear in the timeline in order, with the author, and count as activity', async () => {
    const { project, member, m, mem } = await setup();
    const task = (await create(m, project)).body.task;
    const before = (await m.get(`/api/tasks/${task.id}`)).body.task.updatedAt;

    const first = await mem.post(`/api/tasks/${task.id}/comments`).send({ body: '  First comment  ' });
    expect(first.status).toBe(201);
    expect(first.body.event).toMatchObject({ type: 'comment', body: 'First comment', actor: { id: member.id, name: 'Member' } });
    await m.post(`/api/tasks/${task.id}/comments`).send({ body: 'Second' }).expect(201);

    const items = (await m.get(`/api/tasks/${task.id}/timeline`)).body.items;
    expect(items.map((e) => e.type)).toEqual(['created', 'comment', 'comment']);
    expect(items.map((e) => e.body)).toEqual([null, 'First comment', 'Second']);
    expect(new Date((await m.get(`/api/tasks/${task.id}`)).body.task.updatedAt) > new Date(before)).toBe(true);
  });

  test('an empty or over-long comment is rejected', async () => {
    const { project, m } = await setup();
    const task = (await create(m, project)).body.task;
    expect((await m.post(`/api/tasks/${task.id}/comments`).send({ body: '   ' })).status).toBe(400);
    expect((await m.post(`/api/tasks/${task.id}/comments`).send({ body: 'x'.repeat(5001) })).status).toBe(400);
    expect((await eventsOf(task.id)).filter((e) => e.type === 'comment')).toHaveLength(0);
  });

  test('there is no way to edit or delete a timeline entry through the API', async () => {
    const { project, m } = await setup();
    const task = (await create(m, project)).body.task;
    const comment = (await m.post(`/api/tasks/${task.id}/comments`).send({ body: 'keep me' })).body.event;
    expect((await m.delete(`/api/tasks/${task.id}/comments/${comment.id}`)).status).toBe(404);
    expect((await m.patch(`/api/tasks/${task.id}/comments/${comment.id}`).send({ body: 'x' })).status).toBe(404);
  });
});
