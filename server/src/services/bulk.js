// Bulk actions (docs/spec.md sections 4.7 and 8.11). Each task is handled on its own, in its own
// transaction, by the same service function the single-task endpoint uses, so the rules and the
// history entries are identical. One task failing never undoes the others.
import { STATUS_LABELS } from '@tt/shared';
import { pool } from '../db/pool.js';
import { AppError } from '../errors.js';
import * as tasks from './tasks.js';

/**
 * For "move to Done": a task must be processed after the selected tasks that block it, otherwise
 * "complete A and its blocker B together" would depend on the order they were ticked. Order of
 * selection is kept wherever it does not matter (and if the data somehow has a loop).
 */
export async function orderForCompletion(ids) {
  const { rows } = await pool.query(
    'SELECT task_id, blocker_task_id FROM task_dependencies WHERE task_id = ANY($1::uuid[]) AND blocker_task_id = ANY($1::uuid[])',
    [ids],
  );
  const waitingFor = new Map(ids.map((id) => [id, new Set()]));
  for (const r of rows) waitingFor.get(r.task_id).add(r.blocker_task_id);

  const ordered = [];
  const remaining = [...ids];
  while (remaining.length > 0) {
    const next = remaining.findIndex((id) => [...waitingFor.get(id)].every((b) => !remaining.includes(b)));
    ordered.push(...remaining.splice(next === -1 ? 0 : next, 1));
  }
  return ordered;
}

/** Runs one action on one task. Returns { changed, reason } or throws an AppError. */
async function applyOne(actor, taskId, action) {
  switch (action.type) {
    case 'transition':
      try {
        await tasks.transitionTask(actor, taskId, action.to);
        return { changed: true };
      } catch (err) {
        if (err instanceof AppError && err.code === 'NO_OP_TRANSITION') {
          return { changed: false, reason: `Already ${STATUS_LABELS[action.to]}.` };
        }
        throw err;
      }
    case 'assign':
      return { ...(await tasks.assignUser(actor, taskId, action.userId)), reason: 'Already assigned.' };
    case 'unassign':
      return { ...(await tasks.unassignUser(actor, taskId, action.userId)), reason: 'Was not assigned.' };
    case 'setDueDate':
      return {
        ...(await tasks.updateTaskReportingChange(actor, taskId, { dueDate: action.dueDate })),
        reason: action.dueDate ? 'Already has that due date.' : 'Already has no due date.',
      };
  }
}

export async function runBulk(actor, { taskIds, action }) {
  let ids = [...new Set(taskIds)];
  if (action.type === 'transition' && action.to === 'done') ids = await orderForCompletion(ids);

  const results = [];
  for (const taskId of ids) {
    try {
      const { changed, reason } = await applyOne(actor, taskId, action);
      results.push({ taskId, ref: await tasks.lookupRef(actor, taskId), outcome: changed ? 'updated' : 'unchanged', ...(!changed && { message: reason }) });
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      // An id the user can't see gets no ref, so a bulk call can't be used to peek at other projects.
      results.push({ taskId, ref: await tasks.lookupRef(actor, taskId), outcome: 'rejected', code: err.code, message: err.message });
    }
  }
  const count = (outcome) => results.filter((r) => r.outcome === outcome).length;
  return { summary: { updated: count('updated'), unchanged: count('unchanged'), rejected: count('rejected') }, results };
}
