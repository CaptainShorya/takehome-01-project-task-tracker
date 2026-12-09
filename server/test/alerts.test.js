// Session 5: overdue alerts (T-090 .. T-093).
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

const past = (days) => addDays(today(), -days);

async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const alice = await createUser({ name: 'Alice' });
  const bob = await createUser({ name: 'Bob' });
  const project = await createProject({ ownerId: manager.id });
  for (const u of [manager, alice, bob]) await addMember(project.id, u.id);
  let n = 0;
  const task = async (columns = {}, assignTo = []) => {
    const row = await createTask({ projectId: project.id, createdBy: manager.id, number: (n += 1) });
    const names = Object.keys(columns);
    if (names.length) await query(`UPDATE tasks SET ${names.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [row.id, ...Object.values(columns)]);
    for (const user of assignTo) {
      await query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)', [row.id, user.id, project.id, manager.id]);
    }
    return row;
  };
  return { manager, alice, bob, project, task, m: await signIn(app, manager), a: await signIn(app, alice), b: await signIn(app, bob) };
}

const ids = async (agent) => (await agent.get('/api/alerts').expect(200)).body.items.map((i) => i.task.id);
const count = async (agent) => (await agent.get('/api/alerts/count').expect(200)).body.count;

describe('which tasks are alerts (T-090)', () => {
  test('overdue open tasks are listed, with days overdue; due today, future and done are not', async () => {
    const { task, a } = await setup();
    const overdue = await task({ due_date: past(3) });
    await task({ due_date: today() });
    await task({ due_date: addDays(today(), 2) });
    await task({});
    await task({ due_date: past(5), status: 'done', completed_at: new Date() });
    const body = (await a.get('/api/alerts').expect(200)).body;
    expect(body.count).toBe(1);
    expect(body.items[0]).toMatchObject({ task: { id: overdue.id, status: 'backlog' }, daysOverdue: 3, canDismiss: false });
    expect(await count(a)).toBe(1); // the badge number equals the list
  });

  test('most overdue first; a project you are not in is invisible; sign-in is required', async () => {
    const { manager, task, a } = await setup();
    const newer = await task({ due_date: past(1) });
    const older = await task({ due_date: past(9) });
    const other = await createProject({ ownerId: manager.id });
    await query('UPDATE tasks SET due_date = $2 WHERE id = $1', [(await createTask({ projectId: other.id, createdBy: manager.id, number: 1 })).id, past(4)]);
    expect(await ids(a)).toEqual([older.id, newer.id]);
    await request(app).get('/api/alerts').expect(401);
    await request(app).get('/api/alerts/count').expect(401);
  });

  test('archived projects and finished tasks drop out', async () => {
    const { manager, project, task, a } = await setup();
    const t = await task({ due_date: past(2) });
    expect(await count(a)).toBe(1);
    await query("UPDATE tasks SET status = 'done', completed_at = now() WHERE id = $1", [t.id]);
    expect(await count(a)).toBe(0);
    await task({ due_date: past(2) });
    await query('UPDATE projects SET archived_at = now(), archived_by = $2 WHERE id = $1', [project.id, manager.id]);
    expect(await count(a)).toBe(0);
  });
});

describe('dismissing (T-091)', () => {
  test('an assignee can dismiss: 200 and the count goes down', async () => {
    const { alice, task, a } = await setup();
    const t = await task({ due_date: past(2) }, [alice]);
    expect((await a.get('/api/alerts').expect(200)).body.items[0].canDismiss).toBe(true);
    expect((await a.post(`/api/alerts/${t.id}/dismiss`).expect(200)).body).toEqual({ dismissed: true });
    expect(await count(a)).toBe(0);
    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200); // doing it twice is harmless
  });

  test('someone not assigned gets 403 NOT_ASSIGNED, even a manager', async () => {
    const { alice, task, b, m } = await setup();
    const t = await task({ due_date: past(2) }, [alice]);
    expect((await b.post(`/api/alerts/${t.id}/dismiss`).expect(403)).body.error.code).toBe('NOT_ASSIGNED');
    expect((await m.post(`/api/alerts/${t.id}/dismiss`).expect(403)).body.error.code).toBe('NOT_ASSIGNED');
    expect(await count(b)).toBe(1);
  });

  test('a task that is not overdue gets 409 NOT_OVERDUE', async () => {
    const { alice, task, a } = await setup();
    const dueToday = await task({ due_date: today() }, [alice]);
    const noDate = await task({}, [alice]);
    const finished = await task({ due_date: past(2), status: 'done', completed_at: new Date() }, [alice]);
    for (const t of [dueToday, noDate, finished]) {
      expect((await a.post(`/api/alerts/${t.id}/dismiss`).expect(409)).body.error.code).toBe('NOT_OVERDUE');
    }
  });

  test('unknown id, bad id, or a task you cannot see is 404', async () => {
    const { manager, a } = await setup();
    await a.post('/api/alerts/not-a-uuid/dismiss').expect(404);
    await a.post('/api/alerts/00000000-0000-4000-8000-000000000000/dismiss').expect(404);
    const other = await createProject({ ownerId: manager.id });
    const hidden = await createTask({ projectId: other.id, createdBy: manager.id, number: 1 });
    await a.post(`/api/alerts/${hidden.id}/dismiss`).expect(404);
  });
});

describe('an alert comes back when the due date changes (T-092)', () => {
  test('D1 -> D2 (still past) and back to D1 each bring it back', async () => {
    const { alice, task, a, m } = await setup();
    const d1 = past(5);
    const d2 = past(2);
    const t = await task({ due_date: d1 }, [alice]);

    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200);
    expect(await count(a)).toBe(0);

    await m.patch(`/api/tasks/${t.id}`).send({ dueDate: d2 }).expect(200);
    expect(await count(a)).toBe(1); // reappeared after the first change
    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200);
    expect(await count(a)).toBe(0);

    await m.patch(`/api/tasks/${t.id}`).send({ dueDate: d1 }).expect(200);
    expect(await count(a)).toBe(1); // reappeared even though the date is the original one again
  });

  test('saving the same date is not a change, so the alert stays hidden', async () => {
    const { alice, task, a, m } = await setup();
    const t = await task({ due_date: past(5) }, [alice]);
    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200);
    await m.patch(`/api/tasks/${t.id}`).send({ dueDate: past(5) }).expect(200);
    expect(await count(a)).toBe(0);
  });

  test('a bulk due-date change brings it back too', async () => {
    const { alice, task, a, m } = await setup();
    const t = await task({ due_date: past(5) }, [alice]);
    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200);
    await m.post('/api/tasks/bulk').send({ taskIds: [t.id], action: { type: 'setDueDate', dueDate: past(1) } }).expect(200);
    expect(await count(a)).toBe(1);
  });

  test('moving the date to the future removes the alert', async () => {
    const { alice, task, a, m } = await setup();
    const t = await task({ due_date: past(5) }, [alice]);
    await m.patch(`/api/tasks/${t.id}`).send({ dueDate: addDays(today(), 3) }).expect(200);
    expect(await count(a)).toBe(0);
  });
});

describe('dismissal is per person (T-093)', () => {
  test('Alice dismisses; Bob, also assigned, still sees the alert', async () => {
    const { alice, bob, task, a, b } = await setup();
    const t = await task({ due_date: past(3) }, [alice, bob]);
    await a.post(`/api/alerts/${t.id}/dismiss`).expect(200);
    expect(await count(a)).toBe(0);
    expect(await count(b)).toBe(1);
    expect(await ids(b)).toEqual([t.id]);
  });
});
