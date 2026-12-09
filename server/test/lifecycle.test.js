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

const mk = async (agent, project, title = 'Task') => (await agent.post(`/api/projects/${project.id}/tasks`).send({ title }).expect(201)).body.task;
const move = (agent, task, to) => agent.post(`/api/tasks/${task.id}/transitions`).send({ to });
const get = async (agent, task) => (await agent.get(`/api/tasks/${task.id}`)).body.task;
const eventTypes = async (taskId) => (await query('SELECT type FROM task_events WHERE task_id = $1 ORDER BY id', [taskId])).rows.map((r) => r.type);

describe('status transitions', () => {
  test('T-031 happy path Backlog -> Done, completed_at is set and events are written', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    for (const to of ['in_progress', 'in_review', 'done']) {
      const res = await move(mem, t, to);
      expect(res.status).toBe(200);
      expect(res.body.task.status).toBe(to);
    }
    const done = await get(mem, t);
    expect(done.completedAt).not.toBeNull();
    expect(await eventTypes(t.id)).toEqual(['created', 'status_changed', 'status_changed', 'status_changed']);
  });

  test('T-032 illegal move is refused with a readable reason and the legal alternatives', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    const res = await move(mem, t, 'done');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
    expect(res.body.error.message).toBe("Can't move from Backlog to Done. A task in Backlog can only move to In Progress.");
    expect(res.body.error.details.legalTargets).toEqual(['in_progress']);
    expect((await get(mem, t)).status).toBe('backlog');
  });

  test('moving to the current status is NO_OP_TRANSITION and writes no event', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    const res = await move(mem, t, 'backlog');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_OP_TRANSITION');
    expect(await eventTypes(t.id)).toEqual(['created']);
  });

  test('an unknown status is a 400', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    expect((await move(mem, t, 'finished')).status).toBe(400);
  });

  test('T-033 blocking remembers where it came from and unblocking returns exactly there', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    await move(mem, t, 'in_progress');
    await move(mem, t, 'in_review');
    const blocked = (await move(mem, t, 'blocked')).body.task;
    expect(blocked.blockedFrom).toBe('in_review');
    expect(blocked.allowedTransitions).toEqual([{ to: 'in_review', enabled: true }]);

    const wrong = await move(mem, t, 'in_progress');
    expect(wrong.status).toBe(409);
    expect(wrong.body.error.message).toContain('blocked from In Review');

    const back = (await move(mem, t, 'in_review')).body.task;
    expect(back.status).toBe('in_review');
    expect(back.blockedFrom).toBeNull();
  });

  test('T-034 reopening a Done task goes to In Progress and clears completed_at', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    for (const to of ['in_progress', 'in_review', 'done']) await move(mem, t, to);
    const reopened = (await move(mem, t, 'in_progress')).body.task;
    expect(reopened.status).toBe('in_progress');
    expect(reopened.completedAt).toBeNull();
  });

  test('In Review cannot go back to In Progress', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    await move(mem, t, 'in_progress');
    await move(mem, t, 'in_review');
    expect((await move(mem, t, 'in_progress')).body.error.code).toBe('ILLEGAL_TRANSITION');
  });

  test('T-035 Done is refused while any blocker is unfinished, and names the blockers', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project, 'Main');
    const b = await mk(mem, project, 'Set up CI');
    await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`).expect(200);
    await move(mem, a, 'in_progress');
    await move(mem, a, 'in_review');

    const shown = await get(mem, a);
    const done = shown.allowedTransitions.find((x) => x.to === 'done');
    expect(done.enabled).toBe(false);
    expect(done.reason).toContain('Set up CI');

    const res = await move(mem, a, 'done');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BLOCKERS_UNFINISHED');
    expect(res.body.error.message).toContain(`${b.ref} 'Set up CI' (Backlog)`);
    expect(res.body.error.details.blockers).toHaveLength(1);

    for (const to of ['in_progress', 'in_review', 'done']) await move(mem, b, to);
    expect((await move(mem, a, 'done')).status).toBe(200);
  });

  test('a deleted blocker no longer holds the task back', async () => {
    const { project, m, mem } = await setup();
    const a = await mk(mem, project);
    const b = await mk(mem, project);
    await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`).expect(200);
    await m.delete(`/api/tasks/${b.id}`).expect(204);
    await move(mem, a, 'in_progress');
    await move(mem, a, 'in_review');
    expect((await move(mem, a, 'done')).status).toBe(200);
  });

  test('T-036 two simultaneous moves of the same task: one wins, one is refused', async () => {
    const { project, mem, m } = await setup();
    const t = await mk(mem, project);
    const [r1, r2] = await Promise.all([move(mem, t, 'in_progress'), move(m, t, 'in_progress')]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect(await eventTypes(t.id)).toEqual(['created', 'status_changed']);
  });

  test('archived project: transitions are refused, and the move shows as disabled', async () => {
    const { project, m, mem } = await setup();
    const t = await mk(mem, project);
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    const res = await move(mem, t, 'in_progress');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROJECT_ARCHIVED');
    expect((await get(mem, t)).allowedTransitions[0].enabled).toBe(false);
  });

  test('someone who cannot see the task gets 404', async () => {
    const { project, mem, out } = await setup();
    const t = await mk(mem, project);
    expect((await move(out, t, 'in_progress')).status).toBe(404);
  });

  test('allowedTransitions for a new task offers only In Progress', async () => {
    const { project, mem } = await setup();
    const t = await mk(mem, project);
    expect(t.allowedTransitions).toEqual([{ to: 'in_progress', enabled: true }]);
  });
});

describe('blockers', () => {
  test('T-023 add and remove a blocker, recorded on the blocked task; repeating is unchanged', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project);
    const b = await mk(mem, project);
    const first = await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`);
    expect(first.status).toBe(200);
    expect(first.body.changed).toBe(true);
    expect(first.body.task.blockers.map((x) => x.id)).toEqual([b.id]);
    expect((await get(mem, b)).blocking.map((x) => x.id)).toEqual([a.id]);

    const again = await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`);
    expect(again.body.changed).toBe(false);

    const removed = await mem.delete(`/api/tasks/${a.id}/blockers/${b.id}`);
    expect(removed.body.changed).toBe(true);
    expect(removed.body.task.blockers).toEqual([]);
    expect((await mem.delete(`/api/tasks/${a.id}/blockers/${b.id}`)).body.changed).toBe(false);
    expect(await eventTypes(a.id)).toEqual(['created', 'blocker_added', 'blocker_removed']);
  });

  test('T-024 self-dependency is 400, other project is 400, cycles are 409', async () => {
    const { project, manager, mem, m } = await setup();
    const a = await mk(mem, project, 'A');
    const b = await mk(mem, project, 'B');
    const c = await mk(mem, project, 'C');

    const self = await mem.put(`/api/tasks/${a.id}/blockers/${a.id}`);
    expect([self.status, self.body.error.code]).toEqual([400, 'SELF_DEPENDENCY']);

    const other = await createProject({ ownerId: manager.id });
    await addMember(other.id, manager.id);
    const x = await mk(m, other, 'X');
    const cross = await m.put(`/api/tasks/${a.id}/blockers/${x.id}`);
    expect([cross.status, cross.body.error.code]).toEqual([400, 'CROSS_PROJECT_DEPENDENCY']);

    await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`).expect(200); // B blocks A
    const two = await mem.put(`/api/tasks/${b.id}/blockers/${a.id}`); // A blocks B: 2-cycle
    expect([two.status, two.body.error.code]).toEqual([409, 'DEPENDENCY_CYCLE']);

    await mem.put(`/api/tasks/${b.id}/blockers/${c.id}`).expect(200); // C blocks B
    const three = await mem.put(`/api/tasks/${c.id}/blockers/${a.id}`); // A blocks C: A<-B<-C<-A
    expect([three.status, three.body.error.code]).toEqual([409, 'DEPENDENCY_CYCLE']);

    const { rows } = await query('SELECT count(*)::int AS n FROM task_dependencies WHERE project_id = $1', [project.id]);
    expect(rows[0].n).toBe(2);
  });

  test('a blocker you cannot see, or that does not exist, is 404', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project);
    const res = await mem.put(`/api/tasks/${a.id}/blockers/00000000-0000-4000-8000-000000000000`);
    expect(res.status).toBe(404);
  });

  test('adding an unfinished blocker to a Done task is allowed and does not move it', async () => {
    const { project, mem } = await setup();
    const a = await mk(mem, project);
    const b = await mk(mem, project);
    for (const to of ['in_progress', 'in_review', 'done']) await move(mem, a, to);
    await mem.put(`/api/tasks/${a.id}/blockers/${b.id}`).expect(200);
    expect((await get(mem, a)).status).toBe('done');
  });
});

describe('assignment', () => {
  test('T-040 assign a member and unassign; repeating changes nothing and writes nothing', async () => {
    const { project, member, mem } = await setup();
    const t = await mk(mem, project);
    const first = await mem.put(`/api/tasks/${t.id}/assignees/${member.id}`);
    expect(first.status).toBe(200);
    expect(first.body.changed).toBe(true);
    expect(first.body.task.assignees.map((a) => a.id)).toEqual([member.id]);

    const again = await mem.put(`/api/tasks/${t.id}/assignees/${member.id}`);
    expect(again.body.changed).toBe(false);

    const removed = await mem.delete(`/api/tasks/${t.id}/assignees/${member.id}`);
    expect(removed.body.changed).toBe(true);
    expect(removed.body.task.assignees).toEqual([]);
    expect((await mem.delete(`/api/tasks/${t.id}/assignees/${member.id}`)).body.changed).toBe(false);
    expect(await eventTypes(t.id)).toEqual(['created', 'assigned', 'unassigned']);
  });

  test('T-041 a non-member cannot be assigned', async () => {
    const { project, outsider, mem } = await setup();
    const t = await mk(mem, project);
    const res = await mem.put(`/api/tasks/${t.id}/assignees/${outsider.id}`);
    expect([res.status, res.body.error.code]).toEqual([409, 'NOT_A_PROJECT_MEMBER']);
    const unknown = await mem.put(`/api/tasks/${t.id}/assignees/00000000-0000-4000-8000-000000000000`);
    expect(unknown.status).toBe(409);
  });

  test('assigning on an archived project is refused; an outsider gets 404', async () => {
    const { project, member, m, mem, out } = await setup();
    const t = await mk(mem, project);
    expect((await out.put(`/api/tasks/${t.id}/assignees/${member.id}`)).status).toBe(404);
    await m.post(`/api/projects/${project.id}/archive`).expect(200);
    expect((await mem.put(`/api/tasks/${t.id}/assignees/${member.id}`)).body.error.code).toBe('PROJECT_ARCHIVED');
  });
});
