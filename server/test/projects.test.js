import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { addMember, createUser, signIn } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

let keyCounter = 0;
const uniqueKey = () => `P${String(Date.now()).slice(-5)}${(keyCounter++).toString(36).toUpperCase()}`.slice(0, 10);

async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const member = await createUser({ name: 'Member' });
  const outsider = await createUser({ name: 'Outsider' });
  const m = await signIn(app, manager);
  const created = await m.post('/api/projects').send({ key: uniqueKey().toLowerCase(), name: 'Alpha', ownerId: manager.id });
  expect(created.status).toBe(201);
  const project = created.body.project;
  await m.post(`/api/projects/${project.id}/members`).send({ userId: member.id }).expect(200);
  return { manager, member, outsider, project, m, mem: await signIn(app, member), out: await signIn(app, outsider) };
}

describe('projects', () => {
  test('a manager creates a project: key is upper-cased and the owner becomes a member', async () => {
    const { project, manager, m } = await setup();
    expect(project.key).toBe(project.key.toUpperCase());
    expect(project.owner.id).toBe(manager.id);
    expect(project.memberCount).toBe(1); // just the owner, at the moment of creation
    const members = await m.get(`/api/projects/${project.id}/members`);
    expect(members.body.items.some((u) => u.id === manager.id && u.isOwner)).toBe(true);
  });

  test('a member cannot create, edit, archive or manage members (403)', async () => {
    const { project, member, mem } = await setup();
    expect((await mem.post('/api/projects').send({ key: 'ZZZ', name: 'x', ownerId: member.id })).status).toBe(403);
    expect((await mem.patch(`/api/projects/${project.id}`).send({ name: 'Hacked' })).status).toBe(403);
    expect((await mem.post(`/api/projects/${project.id}/archive`)).status).toBe(403);
    expect((await mem.post(`/api/projects/${project.id}/members`).send({ userId: member.id })).status).toBe(403);
    expect((await mem.get('/api/users')).status).toBe(403);
  });

  test('validation: bad key, blank name, unknown owner', async () => {
    const { manager, m } = await setup();
    const badKey = await m.post('/api/projects').send({ key: '1x', name: 'N', ownerId: manager.id });
    expect(badKey.status).toBe(400);
    expect(badKey.body.error.code).toBe('VALIDATION_FAILED');
    expect((await m.post('/api/projects').send({ key: 'OKK', name: '   ', ownerId: manager.id })).status).toBe(400);
    const noOwner = await m.post('/api/projects').send({ key: 'OKK', name: 'N', ownerId: '00000000-0000-4000-8000-000000000000' });
    expect(noOwner.status).toBe(400);
  });

  test('a duplicate key is refused with 409 DUPLICATE_KEY, even for an archived project', async () => {
    const { project, manager, m } = await setup();
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const dup = await m.post('/api/projects').send({ key: project.key.toLowerCase(), name: 'Again', ownerId: manager.id });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_KEY');
  });

  test('T-005 a member sees only projects they belong to; others look like they do not exist', async () => {
    const { project, outsider, member, mem, out, m } = await setup();
    const mine = await mem.get('/api/projects');
    expect(mine.body.items.map((p) => p.id)).toContain(project.id);

    const theirs = await out.get('/api/projects');
    expect(theirs.body.items.map((p) => p.id)).not.toContain(project.id);
    for (const path of [`/api/projects/${project.id}`, `/api/projects/${project.id}/members`]) {
      expect((await out.get(path)).status).toBe(404);
    }
    // A manager sees every project, including ones they are not a member of.
    expect((await m.get('/api/projects')).body.items.map((p) => p.id)).toContain(project.id);
    expect(outsider.id).not.toBe(member.id);
  });

  test('anonymous requests get 401 and a malformed id gets 404', async () => {
    const { m } = await setup();
    const anon = (await import('supertest')).default(app);
    expect((await anon.get('/api/projects')).status).toBe(401);
    expect((await m.get('/api/projects/not-a-uuid')).status).toBe(404);
  });

  test('archive hides a project from default views, restore brings it back; repeating is 409', async () => {
    const { project, m } = await setup();
    expect((await m.post(`/api/projects/${project.id}/archive`)).body.project.archived).toBe(true);
    expect((await m.get('/api/projects')).body.items.map((p) => p.id)).not.toContain(project.id);
    const withArchived = await m.get('/api/projects?includeArchived=true');
    expect(withArchived.body.items.find((p) => p.id === project.id).archived).toBe(true);
    expect((await m.post(`/api/projects/${project.id}/archive`)).status).toBe(409);

    expect((await m.post(`/api/projects/${project.id}/restore`)).body.project.archived).toBe(false);
    expect((await m.post(`/api/projects/${project.id}/restore`)).status).toBe(409);
  });

  test('an archived project is read-only: edits and member changes return 409 PROJECT_ARCHIVED', async () => {
    const { project, outsider, m } = await setup();
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const edit = await m.patch(`/api/projects/${project.id}`).send({ name: 'New name' });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('PROJECT_ARCHIVED');
    expect((await m.post(`/api/projects/${project.id}/members`).send({ userId: outsider.id })).status).toBe(409);
  });

  test('editing changes the fields; a new owner is added as a member', async () => {
    const { project, outsider, m } = await setup();
    const res = await m.patch(`/api/projects/${project.id}`).send({ name: 'Renamed', description: 'About', ownerId: outsider.id });
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe('Renamed');
    expect(res.body.project.owner.id).toBe(outsider.id);
    const members = await m.get(`/api/projects/${project.id}/members`);
    expect(members.body.items.map((u) => u.id)).toContain(outsider.id);
  });
});

describe('membership', () => {
  test('adding twice is idempotent, an unknown user is 404, and emails are shown to managers only', async () => {
    const { project, member, outsider, m, mem } = await setup();
    expect((await m.post(`/api/projects/${project.id}/members`).send({ userId: member.id })).body).toEqual({ added: false });
    expect((await m.post(`/api/projects/${project.id}/members`).send({ userId: outsider.id })).body).toEqual({ added: true });
    expect((await m.post(`/api/projects/${project.id}/members`).send({ userId: '00000000-0000-4000-8000-000000000000' })).status).toBe(404);

    const asManager = await m.get(`/api/projects/${project.id}/members`);
    expect(asManager.body.items[0]).toHaveProperty('email');
    const asMember = await mem.get(`/api/projects/${project.id}/members`);
    expect(asMember.body.items[0]).not.toHaveProperty('email');
  });

  test('the owner cannot be removed (409 OWNER_MUST_REMAIN_MEMBER)', async () => {
    const { project, manager, m } = await setup();
    const res = await m.delete(`/api/projects/${project.id}/members/${manager.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OWNER_MUST_REMAIN_MEMBER');
  });

  test('removing a member unassigns them, records it in the task history, and revokes access', async () => {
    const { project, member, m, mem } = await setup();
    const task = (await m.post(`/api/projects/${project.id}/tasks`).send({ title: 'Assigned task' })).body.task;
    await query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $2)', [task.id, member.id, project.id]);

    const res = await m.delete(`/api/projects/${project.id}/members/${member.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ unassignedTaskCount: 1 });

    const timeline = await m.get(`/api/tasks/${task.id}/timeline`);
    expect(timeline.body.items.at(-1).type).toBe('unassigned');
    expect((await m.get(`/api/tasks/${task.id}`)).body.task.assignees).toEqual([]);
    expect((await mem.get(`/api/tasks/${task.id}`)).status).toBe(404); // no longer a member
  });
});
