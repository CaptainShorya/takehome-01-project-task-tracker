// Session 6: the security matrix (T-SEC, plus T-004, T-005, T-006, T-082).
// Every API route is called as (a) nobody, (b) a member who is NOT on the project, (c) a member
// of the project for manager-only routes. The rule: invisible things answer 404 (never 200, and
// never 403, which would confirm the thing exists); manager-only routes answer 403 for members.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { addDays, today } from '../src/clock.js';
import { pool, query } from '../src/db/pool.js';
import { addMember, createProject, createTask, createUser, signIn } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const member = await createUser({ name: 'Insider' });
  const outsider = await createUser({ name: 'Outsider' });
  const project = await createProject({ ownerId: manager.id });
  await addMember(project.id, manager.id);
  await addMember(project.id, member.id);
  const task = await createTask({ projectId: project.id, createdBy: manager.id, number: 1, title: `Secret ${randomUUID()}` });
  const other = await createTask({ projectId: project.id, createdBy: manager.id, number: 2 });
  // Make the task overdue so it would show up in alerts for an assignee.
  await query('UPDATE tasks SET due_date = $2 WHERE id = $1', [task.id, addDays(today(), -3)]);
  await query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)', [task.id, member.id, project.id, manager.id]);
  return {
    manager, member, outsider, project, task, other,
    m: await signIn(app, manager), mem: await signIn(app, member), out: await signIn(app, outsider),
  };
}

/** Every route that names a project or a task, as [label, method, path(ctx), body]. */
const SCOPED_ROUTES = (c) => [
  ['GET project', 'get', `/api/projects/${c.project.id}`],
  ['GET project members', 'get', `/api/projects/${c.project.id}/members`],
  ['POST task in project', 'post', `/api/projects/${c.project.id}/tasks`, { title: 'Sneaky' }],
  ['GET task', 'get', `/api/tasks/${c.task.id}`],
  ['PATCH task', 'patch', `/api/tasks/${c.task.id}`, { title: 'Hijacked' }],
  ['GET timeline', 'get', `/api/tasks/${c.task.id}/timeline`],
  ['POST comment', 'post', `/api/tasks/${c.task.id}/comments`, { body: 'hello' }],
  ['POST transition', 'post', `/api/tasks/${c.task.id}/transitions`, { to: 'in_progress' }],
  ['PUT assignee', 'put', `/api/tasks/${c.task.id}/assignees/${c.outsider.id}`],
  ['DELETE assignee', 'delete', `/api/tasks/${c.task.id}/assignees/${c.member.id}`],
  ['PUT blocker', 'put', `/api/tasks/${c.task.id}/blockers/${c.other.id}`],
  ['DELETE blocker', 'delete', `/api/tasks/${c.task.id}/blockers/${c.other.id}`],
  ['POST dismiss alert', 'post', `/api/alerts/${c.task.id}/dismiss`],
];

/** Routes only a manager may call. A member gets 403 whatever the project. */
const MANAGER_ONLY = (c) => [
  ['POST project', 'post', '/api/projects', { key: 'NOPE', name: 'Nope', ownerId: c.member.id }],
  ['PATCH project', 'patch', `/api/projects/${c.project.id}`, { name: 'Renamed' }],
  ['archive project', 'post', `/api/projects/${c.project.id}/archive`],
  ['restore project', 'post', `/api/projects/${c.project.id}/restore`],
  ['add member', 'post', `/api/projects/${c.project.id}/members`, { userId: c.outsider.id }],
  ['remove member', 'delete', `/api/projects/${c.project.id}/members/${c.member.id}`],
  ['DELETE task', 'delete', `/api/tasks/${c.task.id}`],
  ['list users', 'get', '/api/users'],
];

const call = (agent, [, method, path, body]) => (body ? agent[method](path).send(body) : agent[method](path));

describe('not signed in (T-003)', () => {
  test('every route except login and health answers 401', async () => {
    const c = await setup();
    const everyRoute = [
      ...SCOPED_ROUTES(c), ...MANAGER_ONLY(c),
      ['GET me', 'get', '/api/auth/me'],
      ['list projects', 'get', '/api/projects'],
      ['list tasks', 'get', '/api/tasks'],
      ['export csv', 'get', '/api/tasks/export.csv'],
      ['bulk', 'post', '/api/tasks/bulk', { taskIds: [c.task.id], action: { type: 'transition', to: 'done' } }],
      ['dashboard', 'get', '/api/dashboard'],
      ['alerts', 'get', '/api/alerts'],
      ['alert count', 'get', '/api/alerts/count'],
    ];
    for (const route of everyRoute) {
      const res = await call(request(app), route);
      expect(res.status, route[0]).toBe(401);
    }
  });
});

describe('a member who is not on the project (T-005, T-SEC)', () => {
  test('gets 404 on every project or task route, and nothing changes', async () => {
    const c = await setup();
    const before = (await query('SELECT count(*)::int AS n FROM task_events')).rows[0].n;
    for (const route of SCOPED_ROUTES(c)) {
      // Manager-only routes answer 403 first (the role check runs before the lookup).
      if (MANAGER_ONLY(c).some((r) => r[0] === route[0])) continue;
      const res = await call(c.out, route);
      expect(res.status, route[0]).toBe(404);
      expect(JSON.stringify(res.body), route[0]).not.toContain(c.task.title);
    }
    const after = (await query('SELECT count(*)::int AS n FROM task_events')).rows[0].n;
    expect(after).toBe(before);
    const { rows } = await query('SELECT title, status FROM tasks WHERE id = $1', [c.task.id]);
    expect(rows[0].title).toBe(c.task.title);
    expect(rows[0].status).toBe('backlog');
  });

  test('a made-up id and a real-but-invisible id look the same', async () => {
    const c = await setup();
    const real = await c.out.get(`/api/tasks/${c.task.id}`);
    const fake = await c.out.get(`/api/tasks/${randomUUID()}`);
    const junk = await c.out.get('/api/tasks/not-a-uuid');
    expect(real.status).toBe(404);
    expect(fake.status).toBe(404);
    expect(junk.status).toBe(404);
    expect(real.body).toEqual(fake.body);
  });
});

describe('lists never leak (T-006)', () => {
  test('list, search, CSV, dashboard, alerts and counts exclude the other project', async () => {
    const c = await setup();
    const list = await c.out.get('/api/tasks').expect(200);
    expect(list.body.total).toBe(0);
    const search = await c.out.get('/api/tasks?q=Secret').expect(200);
    expect(search.body.total).toBe(0);
    const byProject = await c.out.get(`/api/tasks?projectId=${c.project.id}`).expect(200);
    expect(byProject.body.total).toBe(0);
    const csv = await c.out.get('/api/tasks/export.csv').expect(200);
    expect(csv.text).not.toContain(c.task.title);
    const dash = await c.out.get('/api/dashboard').expect(200);
    expect(JSON.stringify(dash.body)).not.toContain(c.project.id);
    expect((await c.out.get('/api/alerts')).body.items).toHaveLength(0);
    expect((await c.out.get('/api/alerts/count')).body.count).toBe(0);
    expect((await c.out.get('/api/projects')).body.items.map((p) => p.id)).not.toContain(c.project.id);
  });

  test('bulk on an invisible task is rejected as NOT_FOUND and changes nothing', async () => {
    const c = await setup();
    const res = await c.out.post('/api/tasks/bulk').send({ taskIds: [c.task.id], action: { type: 'transition', to: 'in_progress' } }).expect(200);
    expect(JSON.stringify(res.body)).toContain('NOT_FOUND');
    expect((await query('SELECT status FROM tasks WHERE id = $1', [c.task.id])).rows[0].status).toBe('backlog');
  });

  test('the insider does see the task (the matrix is not just "everything is 404")', async () => {
    const c = await setup();
    await c.mem.get(`/api/tasks/${c.task.id}`).expect(200);
    expect((await c.mem.get('/api/alerts/count')).body.count).toBe(1);
  });
});

describe('manager-only routes as a member (T-004)', () => {
  test('403 for a project member, and 403 for an outsider, with no change in the database', async () => {
    const c = await setup();
    const projectsBefore = (await query('SELECT count(*)::int AS n FROM projects')).rows[0].n;
    for (const agent of [c.mem, c.out]) {
      for (const route of MANAGER_ONLY(c)) {
        const res = await call(agent, route);
        expect(res.status, route[0]).toBe(403);
      }
    }
    expect((await query('SELECT count(*)::int AS n FROM projects')).rows[0].n).toBe(projectsBefore);
    const { rows } = await query('SELECT archived_at, name FROM projects WHERE id = $1', [c.project.id]);
    expect(rows[0].archived_at).toBeNull();
    expect((await query('SELECT count(*)::int AS n FROM tasks WHERE id = $1 AND deleted_at IS NULL', [c.task.id])).rows[0].n).toBe(1);
    expect((await query('SELECT count(*)::int AS n FROM project_members WHERE project_id = $1', [c.project.id])).rows[0].n).toBe(2);
  });
});

describe('history cannot be rewritten (T-082)', () => {
  test('there is no route that edits or deletes comments or events', async () => {
    const c = await setup();
    const comment = (await c.m.post(`/api/tasks/${c.task.id}/comments`).send({ body: 'first' }).expect(201)).body.event;
    const paths = [
      `/api/tasks/${c.task.id}/comments/${comment.id}`,
      `/api/tasks/${c.task.id}/events/${comment.id}`,
      `/api/tasks/${c.task.id}/timeline/${comment.id}`,
      `/api/events/${comment.id}`,
      `/api/comments/${comment.id}`,
    ];
    for (const path of paths) {
      for (const method of ['patch', 'put', 'delete']) {
        const res = await c.m[method](path).send(method === 'delete' ? undefined : { body: 'changed' });
        expect(res.status, `${method} ${path}`).toBe(404);
      }
    }
    // The timeline still shows the original comment.
    const timeline = (await c.m.get(`/api/tasks/${c.task.id}/timeline`).expect(200)).body.items;
    expect(JSON.stringify(timeline)).toContain('first');
  });
});

describe('cross-site and content-type defences', () => {
  test('a state-changing request from another origin is rejected', async () => {
    const c = await setup();
    const res = await c.m.post(`/api/tasks/${c.task.id}/comments`).set('Origin', 'https://evil.example').send({ body: 'x' });
    expect(res.status).toBe(403);
  });

  test('a form-encoded body is rejected with 415', async () => {
    const c = await setup();
    const res = await c.m.post(`/api/tasks/${c.task.id}/comments`).type('form').send('body=x');
    expect(res.status).toBe(415);
  });

  test('the session cookie is HttpOnly and SameSite=Lax', async () => {
    const user = await createUser();
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password }).expect(200);
    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });

  test('security headers are on and nothing says which framework runs', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toBeTruthy();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('injection and error leakage', () => {
  test('SQL in sort, filters and search is refused or treated as plain text', async () => {
    const c = await setup();
    expect((await c.m.get('/api/tasks').query({ sort: 'title; DROP TABLE tasks' })).status).toBe(400);
    expect((await c.m.get('/api/tasks').query({ status: "backlog' OR '1'='1" })).status).toBe(400);
    const res = await c.m.get('/api/tasks').query({ q: "'; DROP TABLE tasks; --" });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect((await query('SELECT count(*)::int AS n FROM tasks')).rows[0].n).toBeGreaterThan(0);
  });

  test('a bad request body gives a clean 400, not a stack trace', async () => {
    const c = await setup();
    const res = await c.m.post(`/api/projects/${c.project.id}/tasks`).set('Content-Type', 'application/json').send('{"title": ');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js:\d+|node_modules/);
  });

  test('unknown API paths answer a JSON 404', async () => {
    const c = await setup();
    const res = await c.m.get('/api/nothing-here');
    expect(res.status).toBe(404);
    expect(res.body.error?.code ?? res.body.code).toBeTruthy();
  });
});

describe('the people list (assignee filter and bulk assign)', () => {
  test('a member sees only project colleagues, by id and name; a manager sees everyone; signed-out gets 401', async () => {
    const c = await setup();
    const mine = (await c.mem.get('/api/users/people').expect(200)).body.items;
    const ids = mine.map((p) => p.id);
    expect(ids).toContain(c.member.id);
    expect(ids).toContain(c.manager.id); // the manager is on the project too
    expect(ids).not.toContain(c.outsider.id);
    expect(Object.keys(mine[0]).sort()).toEqual(['id', 'name']); // no emails
    const outsiderSees = (await c.out.get('/api/users/people').expect(200)).body.items.map((p) => p.id);
    expect(outsiderSees).toEqual([c.outsider.id]);
    const all = (await c.m.get('/api/users/people').expect(200)).body.items.map((p) => p.id);
    expect(all).toEqual(expect.arrayContaining([c.member.id, c.outsider.id]));
    expect((await request(app).get('/api/users/people')).status).toBe(401);
  });

  test('a member can bulk-assign a colleague, but not someone outside the project', async () => {
    const c = await setup();
    const colleague = await createUser({ name: 'Colleague' });
    await addMember(c.project.id, colleague.id);
    const act = (userId) => c.mem.post('/api/tasks/bulk').send({ taskIds: [c.other.id], action: { type: 'assign', userId } }).expect(200);
    expect(JSON.stringify((await act(colleague.id)).body)).toContain('updated');
    expect(JSON.stringify((await act(c.outsider.id)).body)).toContain('NOT_A_PROJECT_MEMBER');
  });
});
