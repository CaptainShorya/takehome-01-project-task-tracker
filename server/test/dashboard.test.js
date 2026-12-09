// Session 5: dashboard numbers (T-070 .. T-072). Dates in the fixtures come from the same clock
// the service uses, and the chart test pins the clock to a fixed moment.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { addDays, weekInfo } from '../src/clock.js';
import { pool, query } from '../src/db/pool.js';
import { getDashboard } from '../src/services/dashboard.js';
import { addMember, createProject, createTask, createUser, signIn } from './helpers.js';

let app;
beforeAll(() => {
  app = createApp();
});
afterAll(() => pool.end());

async function setup() {
  const manager = await createUser({ role: 'manager', name: 'Manager' });
  const member = await createUser({ name: 'Member' });
  const idle = await createUser({ name: 'Idle Member' });
  const project = await createProject({ ownerId: manager.id });
  for (const u of [manager, member, idle]) await addMember(project.id, u.id);
  let n = 0;
  /** A task with exactly the columns given (status 'done' gets a completion time if none is given). */
  const task = async (columns = {}, assignTo = []) => {
    const row = await createTask({ projectId: project.id, createdBy: manager.id, number: (n += 1) });
    const cols = { ...columns };
    if (cols.status === 'done' && !cols.completed_at) cols.completed_at = new Date();
    if (cols.status === 'blocked') cols.blocked_from = 'in_progress';
    const names = Object.keys(cols);
    if (names.length) await query(`UPDATE tasks SET ${names.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [row.id, ...Object.values(cols)]);
    for (const user of assignTo) {
      await query('INSERT INTO task_assignees (task_id, user_id, project_id, assigned_by) VALUES ($1, $2, $3, $4)', [row.id, user.id, project.id, manager.id]);
    }
    return row;
  };
  return { manager, member, idle, project, task, mem: await signIn(app, member) };
}

describe('dashboard headline (T-070)', () => {
  test('numbers follow the definitions and equal the task list for the matching filters', async () => {
    const { member, task, mem } = await setup();
    const w = weekInfo();
    const noonThisWeek = new Date(`${w.weekStart}T12:00:00Z`);
    await task({ due_date: addDays(w.today, -3) }, [member]); // overdue
    await task({ due_date: w.today }); // due today: due this week, not overdue
    await task({ due_date: w.weekEnd, status: 'in_progress' }); // due Sunday
    await task({ due_date: addDays(w.weekEnd, 1) }); // next week: open only
    await task({ status: 'blocked' }); // blocked counts as open
    await task({ status: 'done', completed_at: noonThisWeek, due_date: addDays(w.today, -5) }); // done: not overdue
    await task({ status: 'done', completed_at: new Date(noonThisWeek.getTime() - 8 * 86_400_000) }); // last week

    const d = (await mem.get('/api/dashboard').expect(200)).body;
    expect(d.headline).toEqual({ open: 5, overdue: 1, dueThisWeek: 2, completedThisWeek: 1 });
    expect(d.byStatus.map((s) => s.status)).toEqual(['backlog', 'in_progress', 'in_review', 'blocked', 'done']);
    expect(d.byStatus.map((s) => s.count)).toEqual([3, 1, 0, 1, 2]);

    // The same numbers through the list with the filters the dashboard links use.
    const open = 'status=backlog,in_progress,in_review,blocked';
    const total = async (qs) => (await mem.get(`/api/tasks?${qs}`).expect(200)).body.total;
    expect(await total(open)).toBe(d.headline.open);
    expect(await total('overdue=true')).toBe(d.headline.overdue);
    expect(await total(`${open}&dueFrom=${w.today}&dueTo=${w.weekEnd}`)).toBe(d.headline.dueThisWeek);
    expect(await total(`status=done&completedFrom=${w.weekStart}`)).toBe(d.headline.completedThisWeek);
  });

  test('archived projects and deleted tasks are left out, and a project you are not in is invisible', async () => {
    const { manager, project, task, mem } = await setup();
    await task({ due_date: addDays(weekInfo().today, -2) });
    const deleted = await task({});
    await query('UPDATE tasks SET deleted_at = now(), deleted_by = $2 WHERE id = $1', [deleted.id, manager.id]);
    const other = await createProject({ ownerId: manager.id }); // the member is not in it
    await createTask({ projectId: other.id, createdBy: manager.id, number: 1 });
    expect((await mem.get('/api/dashboard').expect(200)).body.headline.open).toBe(1);

    await query('UPDATE projects SET archived_at = now(), archived_by = $2 WHERE id = $1', [project.id, manager.id]);
    expect((await mem.get('/api/dashboard').expect(200)).body.headline).toEqual({ open: 0, overdue: 0, dueThisWeek: 0, completedThisWeek: 0 });
  });

  test('requires sign-in', async () => {
    await (await import('supertest')).default(app).get('/api/dashboard').expect(401);
  });
});

describe('completions per week (T-071)', () => {
  test('8 weeks, oldest dropped, empty weeks are zero', async () => {
    const { member, task, mem } = await setup();
    const now = new Date('2026-03-18T12:00:00Z'); // a Wednesday; its week starts Monday 2026-03-16
    const monday = '2026-03-16';
    const doneIn = (weeksAgo) => new Date(`${addDays(monday, -7 * weeksAgo + 2)}T12:00:00Z`);
    for (const [weeksAgo, count] of [[0, 2], [1, 1], [2, 3], [4, 1], [6, 2], [7, 1], [8, 5]]) {
      for (let i = 0; i < count; i += 1) await task({ status: 'done', completed_at: doneIn(weeksAgo) });
    }
    const d = await getDashboard({ id: member.id, role: 'member' }, now);
    expect(d.weekStart).toBe(monday);
    expect(d.completionsByWeek).toHaveLength(8);
    expect(d.completionsByWeek[0].weekStart).toBe(addDays(monday, -49));
    expect(d.completionsByWeek[7].weekStart).toBe(monday);
    // oldest first: 7 weeks ago ... this week. The 5 tasks from 8 weeks ago are not shown.
    expect(d.completionsByWeek.map((w) => w.count)).toEqual([1, 2, 0, 1, 0, 3, 1, 2]);

    // Each bar's link (completedFrom + completedTo) lists exactly the tasks in that bar.
    for (const bar of d.completionsByWeek) {
      const qs = `status=done&completedFrom=${bar.weekStart}&completedTo=${addDays(bar.weekStart, 6)}`;
      expect((await mem.get(`/api/tasks?${qs}`).expect(200)).body.total).toBe(bar.count);
    }
  });

  test('a task reopened after completion stops counting', async () => {
    const { member, task } = await setup();
    const now = new Date('2026-03-18T12:00:00Z');
    const t = await task({ status: 'done', completed_at: new Date('2026-03-17T12:00:00Z') });
    expect((await getDashboard({ id: member.id, role: 'member' }, now)).headline.completedThisWeek).toBe(1);
    await query("UPDATE tasks SET status = 'in_progress', completed_at = NULL WHERE id = $1", [t.id]);
    const d = await getDashboard({ id: member.id, role: 'member' }, now);
    expect(d.headline.completedThisWeek).toBe(0);
    expect(d.completionsByWeek[7].count).toBe(0);
  });

  test('the week starts on Monday: Sunday night belongs to the old week, Monday morning to the new one', async () => {
    const { member, task } = await setup();
    const now = new Date('2026-03-18T12:00:00Z');
    await task({ status: 'done', completed_at: new Date('2026-03-15T12:00:00Z') }); // Sunday, last week
    await task({ status: 'done', completed_at: new Date('2026-03-16T12:00:00Z') }); // Monday, this week
    const d = await getDashboard({ id: member.id, role: 'member' }, now);
    expect(d.completionsByWeek[6].count).toBe(1);
    expect(d.completionsByWeek[7].count).toBe(1);
  });
});

describe('workload by assignee (T-072)', () => {
  test('a task with two assignees counts for both; people with nothing open still appear; Unassigned row', async () => {
    const { manager, member, idle, task, mem } = await setup();
    const past = addDays(weekInfo().today, -4);
    await task({ due_date: past }, [member, manager]); // shared and overdue
    await task({}, [member]);
    await task({}, []); // unassigned
    await task({ status: 'done' }, [idle]); // finished work is not workload

    const rows = (await mem.get('/api/dashboard').expect(200)).body.byAssignee;
    const byName = Object.fromEntries(rows.map((r) => [r.user?.name ?? 'Unassigned', r]));
    expect(byName.Member).toMatchObject({ open: 2, overdue: 1 });
    expect(byName.Manager).toMatchObject({ open: 1, overdue: 1 });
    expect(byName['Idle Member']).toMatchObject({ open: 0, overdue: 0 });
    expect(byName.Unassigned).toMatchObject({ user: null, open: 1, overdue: 0 });
    expect(rows[0].user.name).toBe('Member'); // most open tasks first
    expect(rows.map((r) => r.open)).toEqual([...rows.map((r) => r.open)].sort((a, b) => b - a));
  });
});
