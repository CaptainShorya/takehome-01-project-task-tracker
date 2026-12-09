// Session 4: search, filters, sorting, paging, bulk actions and CSV export (T-050 .. T-064).
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { addMember, createProject, createUser, signIn } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const member = await createUser({ name: 'Member' });
  const outsider = await createUser({ name: 'Outsider' });
  const project = await createProject({ ownerId: manager.id });
  await addMember(project.id, manager.id);
  await addMember(project.id, member.id);
  return { project, manager, member, outsider, m: await signIn(app, manager), mem: await signIn(app, member), out: await signIn(app, outsider) };
}

/** Creates a task through the API, then sets any columns the API does not allow (status, dates). */
async function mk(agent, project, fields = {}, columns = {}) {
  const task = (await agent.post(`/api/projects/${project.id}/tasks`).send({ title: 'Task', ...fields }).expect(201)).body.task;
  if (columns.status === 'done') columns = { ...columns, completed_at: new Date() }; // the database requires it
  const names = Object.keys(columns);
  if (names.length > 0) {
    // one UPDATE, because the database checks status and completed_at together
    await query(`UPDATE tasks SET ${names.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [task.id, ...Object.values(columns)]);
  }
  return task;
}
const refs = (res) => res.body.items.map((t) => t.title);

describe('search and filters', () => {
  test('T-050 search matches title and description, case-insensitively; % and _ are literal', async () => {
    const { project, mem } = await setup();
    await mk(mem, project, { title: 'OAuth setup' });
    await mk(mem, project, { title: 'Other', description: 'we need AUTH here' });
    await mk(mem, project, { title: 'Discount 50% off' });
    await mk(mem, project, { title: 'Fifty percent' });
    await mk(mem, project, { title: 'a_b' });
    await mk(mem, project, { title: 'axb' });

    const auth = await mem.get('/api/tasks?q=auth');
    expect(refs(auth).sort()).toEqual(['OAuth setup', 'Other']);
    expect(refs(await mem.get('/api/tasks?q=50%25'))).toEqual(['Discount 50% off']);
    expect(refs(await mem.get('/api/tasks?q=a_b'))).toEqual(['a_b']);
  });

  test('T-051 filters combine with AND, values inside one filter with OR', async () => {
    const { project, mem, member } = await setup();
    const long = '2000-01-01';
    const future = '2999-01-01';
    await mk(mem, project, { title: 'hit1', priority: 'high', dueDate: long }, { status: 'in_progress' });
    await mk(mem, project, { title: 'hit2', priority: 'high', dueDate: long }, { status: 'in_review' });
    await mk(mem, project, { title: 'wrong priority', priority: 'low', dueDate: long }, { status: 'in_progress' });
    await mk(mem, project, { title: 'not overdue', priority: 'high', dueDate: future }, { status: 'in_progress' });
    await mk(mem, project, { title: 'done', priority: 'high', dueDate: long }, { status: 'done' });
    await mk(mem, project, { title: 'wrong status', priority: 'high', dueDate: long }, { status: 'backlog' });

    const res = await mem.get('/api/tasks?status=in_progress,in_review&priority=high&overdue=true');
    expect(refs(res).sort()).toEqual(['hit1', 'hit2']);
    expect(res.body.total).toBe(2);
    expect((await mem.get('/api/tasks?overdue=true&status=done')).body.total).toBe(0); // done is never overdue
    expect(member.id).toBeTruthy();
  });

  test('assignee filter: me, none and a user id; project filter ignores projects the user cannot see', async () => {
    const { project, m, mem, member, manager, out } = await setup();
    const mine = await mk(mem, project, { title: 'mine' });
    await mk(mem, project, { title: 'nobody' });
    await mem.put(`/api/tasks/${mine.id}/assignees/${member.id}`).expect(200);

    expect(refs(await mem.get('/api/tasks?assignee=me'))).toEqual(['mine']);
    expect(refs(await mem.get('/api/tasks?assignee=none'))).toEqual(['nobody']);
    expect(refs(await m.get(`/api/tasks?assignee=${member.id}`))).toEqual(['mine']);
    expect((await m.get('/api/tasks?assignee=me')).body.total).toBe(0);

    const other = await createProject({ ownerId: manager.id });
    await mk(m, other, { title: 'elsewhere' });
    expect(refs(await mem.get(`/api/tasks?projectId=${other.id}`))).toEqual([]); // member isn't in `other`
    expect((await out.get(`/api/tasks?projectId=${project.id}`)).body.total).toBe(0); // outsider sees nothing
  });

  test('deleted tasks and archived projects are left out unless asked for', async () => {
    const { project, m } = await setup();
    const gone = await mk(m, project, { title: 'gone' });
    await mk(m, project, { title: 'stays' });
    await m.delete(`/api/tasks/${gone.id}`).expect(204);
    expect(refs(await m.get(`/api/tasks?projectId=${project.id}`))).toEqual(['stays']);
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    expect((await m.get(`/api/tasks?projectId=${project.id}`)).body.total).toBe(0);
    expect((await m.get(`/api/tasks?projectId=${project.id}&includeArchived=true`)).body.total).toBe(1);
  });
});

describe('sorting and paging', () => {
  test('T-052 dueDate sorts with empty dates last in both directions', async () => {
    const { project, mem } = await setup();
    await mk(mem, project, { title: 'none' });
    await mk(mem, project, { title: 'late', dueDate: '2030-05-01' });
    await mk(mem, project, { title: 'early', dueDate: '2030-01-01' });
    expect(refs(await mem.get('/api/tasks?sort=dueDate&order=asc'))).toEqual(['early', 'late', 'none']);
    expect(refs(await mem.get('/api/tasks?sort=dueDate&order=desc'))).toEqual(['late', 'early', 'none']);
  });

  test('priority sorts by importance, not alphabetically (default: highest first)', async () => {
    const { project, mem } = await setup();
    for (const priority of ['low', 'urgent', 'medium', 'high']) await mk(mem, project, { title: priority, priority });
    expect(refs(await mem.get('/api/tasks?sort=priority'))).toEqual(['urgent', 'high', 'medium', 'low']);
    expect(refs(await mem.get('/api/tasks?sort=priority&order=asc'))).toEqual(['low', 'medium', 'high', 'urgent']);
  });

  test('T-053 paging: 57 matches, page 3 of 25 has 7; a page past the end is empty but total stays', async () => {
    const { project, mem } = await setup();
    await query(
      `INSERT INTO tasks (project_id, number, title, created_by)
       SELECT $1, g, 'bulk ' || g, $2 FROM generate_series(1, 57) g`,
      [project.id, (await query('SELECT owner_id FROM projects WHERE id = $1', [project.id])).rows[0].owner_id],
    );
    const page3 = await mem.get('/api/tasks?projectId=' + project.id + '&page=3&pageSize=25');
    expect(page3.body.items).toHaveLength(7);
    expect(page3.body.total).toBe(57);
    const page9 = await mem.get('/api/tasks?projectId=' + project.id + '&page=9&pageSize=25');
    expect(page9.status).toBe(200);
    expect(page9.body.items).toEqual([]);
    expect(page9.body.total).toBe(57);
    expect((await mem.get('/api/tasks?pageSize=101')).status).toBe(400);
  });

  test('T-054 an unknown sort field or bad value is a 400, never reaches SQL', async () => {
    const { mem } = await setup();
    expect((await mem.get('/api/tasks?sort=title;%20DROP%20TABLE%20tasks')).status).toBe(400);
    expect((await mem.get('/api/tasks?order=sideways')).status).toBe(400);
    expect((await mem.get('/api/tasks?status=nonsense')).status).toBe(400);
    expect((await mem.get('/api/tasks?assignee=bob')).status).toBe(400);
    expect((await mem.get('/api/tasks?projectId=nope')).status).toBe(400);
  });
});

describe('bulk actions', () => {
  const bulk = (agent, taskIds, action) => agent.post('/api/tasks/bulk').send({ taskIds, action });
  const outcomes = (res) => res.body.results.map((r) => r.outcome);

  test('T-060 bulk Done: updated / rejected BLOCKERS_UNFINISHED / unchanged / rejected NOT_FOUND', async () => {
    const { project, m, mem, out } = await setup();
    const legal = await mk(mem, project, { title: 'legal' }, { status: 'in_review' });
    const blocker = await mk(mem, project, { title: 'blocker' });
    const blocked = await mk(mem, project, { title: 'blocked' }, { status: 'in_review' });
    await mem.put(`/api/tasks/${blocked.id}/blockers/${blocker.id}`).expect(200);
    const already = await mk(mem, project, { title: 'already' }, { status: 'done' });
    const foreign = await mk(m, project, { title: 'foreign' });

    const res = await bulk(out, [foreign.id], { type: 'transition', to: 'done' }); // outsider can't see it
    expect(res.status).toBe(200);
    expect(res.body.results[0]).toMatchObject({ outcome: 'rejected', code: 'NOT_FOUND', ref: null });

    const real = await bulk(mem, [legal.id, blocked.id, already.id, '00000000-0000-4000-8000-000000000000'], { type: 'transition', to: 'done' });
    expect(real.status).toBe(200);
    expect(outcomes(real)).toEqual(['updated', 'rejected', 'unchanged', 'rejected']);
    expect(real.body.results[1].code).toBe('BLOCKERS_UNFINISHED');
    expect(real.body.results[2].message).toBe('Already Done.');
    expect(real.body.results[3].code).toBe('NOT_FOUND');
    expect(real.body.summary).toEqual({ updated: 1, unchanged: 1, rejected: 2 });
    // one task failing did not undo the successful one
    expect((await mem.get(`/api/tasks/${legal.id}`)).body.task.status).toBe('done');
  });

  test('T-061 completing a task and its blocker together works whatever order they were selected in', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project, { title: 'A' }, { status: 'in_review' });
    const b = await mk(mem, project, { title: 'B' }, { status: 'in_review' });
    await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`).expect(200); // B blocks A
    const res = await bulk(mem, [a.id, b.id], { type: 'transition', to: 'done' });
    expect(outcomes(res)).toEqual(['updated', 'updated']);
    expect(res.body.results[0].taskId).toBe(b.id); // blocker went first
  });

  test('duplicate ids are processed once; bad envelopes are 400 and change nothing', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    const res = await bulk(mem, [t.id, t.id], { type: 'transition', to: 'in_progress' });
    expect(res.body.results).toHaveLength(1);
    expect((await bulk(mem, [], { type: 'transition', to: 'done' })).status).toBe(400);
    expect((await bulk(mem, Array(101).fill(t.id), { type: 'transition', to: 'done' })).status).toBe(400);
    expect((await bulk(mem, [t.id], { type: 'explode' })).status).toBe(400);
    expect((await bulk(mem, ['x'], { type: 'transition', to: 'done' })).status).toBe(400);
  });

  test('T-062 bulk assign: rejected where the user is not a project member; unassign; history is written', async () => {
    const { project, manager, member, m } = await setup();
    const otherProject = await createProject({ ownerId: manager.id });
    await addMember(otherProject.id, manager.id); // member is NOT in otherProject
    const t1 = await mk(m, project, { title: 't1' });
    const t2 = await mk(m, otherProject, { title: 't2' });

    const res = await bulk(m, [t1.id, t2.id], { type: 'assign', userId: member.id });
    expect(outcomes(res)).toEqual(['updated', 'rejected']);
    expect(res.body.results[1].code).toBe('NOT_A_PROJECT_MEMBER');
    expect(outcomes(await bulk(m, [t1.id], { type: 'assign', userId: member.id }))).toEqual(['unchanged']);

    expect(outcomes(await bulk(m, [t1.id, t2.id], { type: 'unassign', userId: member.id }))).toEqual(['updated', 'unchanged']);
    const types = (await query('SELECT type FROM task_events WHERE task_id = $1 ORDER BY id', [t1.id])).rows.map((r) => r.type);
    expect(types).toEqual(['created', 'assigned', 'unassigned']);
  });

  test('T-063 bulk due date: set, same date is unchanged, clear', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project, { title: 'a', dueDate: '2030-01-01' });
    const b = await mk(mem, project, { title: 'b' });
    const res = await bulk(mem, [a.id, b.id], { type: 'setDueDate', dueDate: '2030-01-01' });
    expect(outcomes(res)).toEqual(['unchanged', 'updated']);
    const revision = async (id) => (await query('SELECT due_date_revision FROM tasks WHERE id = $1', [id])).rows[0].due_date_revision;
    expect(await revision(a.id)).toBe(0);
    expect(await revision(b.id)).toBe(1);
    expect(outcomes(await bulk(mem, [a.id, b.id], { type: 'setDueDate', dueDate: null }))).toEqual(['updated', 'updated']);
    expect((await mem.get(`/api/tasks/${a.id}`)).body.task.dueDate).toBeNull();
  });

  test('tasks in an archived project are rejected with PROJECT_ARCHIVED', async () => {
    const { project, m } = await setup();
    const t = await mk(m, project);
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const res = await bulk(m, [t.id], { type: 'transition', to: 'in_progress' });
    expect(res.body.results[0]).toMatchObject({ outcome: 'rejected', code: 'PROJECT_ARCHIVED' });
  });
});

describe('CSV export', () => {
  test('T-064 exports every matching row (not one page) with formula protection and quoting', async () => {
    const { project, mem, member } = await setup();
    await mk(mem, project, { title: '=SUM(A1)' });
    await mk(mem, project, { title: 'Has, comma and "quotes"' });
    await mk(mem, project, { title: 'Plain', dueDate: '2000-01-01' });
    const assigned = await mk(mem, project, { title: '@mention' });
    await mem.put(`/api/tasks/${assigned.id}/assignees/${member.id}`).expect(200);

    const res = await mem.get(`/api/tasks/export.csv?projectId=${project.id}&pageSize=1&sort=dueDate&order=asc`).buffer(true).parse((r, cb) => {
      let data = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (data += c));
      r.on('end', () => cb(null, data));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="tasks-\d{8}\.csv"$/);
    expect(res.headers['x-export-truncated']).toBeUndefined();

    const text = res.body;
    expect(text.startsWith('﻿Ref,Project,Title,Status,Priority,Due date,Overdue,Assignees,Blocked by,Created,Updated,Completed\r\n')).toBe(true);
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(5); // header + 4 rows, although pageSize=1
    expect(text).toContain(",'=SUM(A1),"); // formula neutralised
    expect(text).toContain(",'@mention,");
    expect(text).toContain('"Has, comma and ""quotes"""');
    expect(lines[1]).toContain(',2000-01-01,Yes,'); // sorted first, and overdue
    expect(text).toContain(`,${member.name},`); // assignee name present
  });

  test('export respects visibility and rejects bad filters', async () => {
    const { project, m, out } = await setup();
    await mk(m, project, { title: 'secret' });
    const res = await out.get('/api/tasks/export.csv');
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('secret');
    expect((await out.get('/api/tasks/export.csv?sort=bogus')).status).toBe(400);
  });
});
