import { Router } from 'express';
import { ERROR_CODES, STATUSES, bulkSchema, commentSchema, listQuerySchema, updateTaskSchema } from '@tt/shared';
import { requireAuth } from '../auth/requireAuth.js';
import { AppError } from '../errors.js';
import { requireManager, uuidParam } from '../policies/access.js';
import { runBulk } from '../services/bulk.js';
import { toCsv } from '../services/csv.js';
import { CSV_HEADER, exportRows, listTasks } from '../services/listing.js';
import * as tasks from '../services/tasks.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

function validationError(path, message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, 'Some fields are invalid.', [{ path, message }]);
}

// GET /api/tasks?q=&projectId=a,b&status=&assignee=me&priority=&overdue=true&sort=&order=&page=&pageSize=
tasksRouter.get('/', async (req, res) => {
  res.json(await listTasks(req.user, listQuerySchema.parse(req.query)));
});

// GET /api/tasks/export.csv  (same filters and sort as the list; every matching row, not one page)
tasksRouter.get('/export.csv', async (req, res) => {
  const { rows, truncated } = await exportRows(req.user, listQuerySchema.parse(req.query));
  const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="tasks-${stamp}.csv"`,
    ...(truncated && { 'X-Export-Truncated': 'true' }),
  });
  res.send(toCsv(CSV_HEADER, rows));
});

// POST /api/tasks/bulk  { taskIds, action }  -> 200 with one outcome per task
tasksRouter.post('/bulk', async (req, res) => {
  res.json(await runBulk(req.user, bulkSchema.parse(req.body ?? {})));
});

tasksRouter.get('/:id', async (req, res) => {
  res.json({ task: await tasks.getTask(req.user, uuidParam(req.params.id)) });
});

tasksRouter.patch('/:id', async (req, res) => {
  const body = req.body ?? {};
  // Status only changes through the transitions endpoint, which enforces the lifecycle rules.
  if ('status' in body) throw validationError('status', 'Status can not be edited here. Use a status transition.');
  const changes = updateTaskSchema.parse(body);
  res.json({ task: await tasks.updateTask(req.user, uuidParam(req.params.id), changes) });
});

tasksRouter.delete('/:id', requireManager, async (req, res) => {
  await tasks.deleteTask(req.user, uuidParam(req.params.id));
  res.status(204).end();
});

tasksRouter.get('/:id/timeline', async (req, res) => {
  res.json({ items: await tasks.getTimeline(req.user, uuidParam(req.params.id)) });
});

tasksRouter.post('/:id/comments', async (req, res) => {
  const { body } = commentSchema.parse(req.body ?? {});
  res.status(201).json({ event: await tasks.addComment(req.user, uuidParam(req.params.id), body) });
});

tasksRouter.post('/:id/transitions', async (req, res) => {
  const to = req.body?.to;
  if (!STATUSES.includes(to)) throw validationError('to', `Must be one of: ${STATUSES.join(', ')}`);
  res.json({ task: await tasks.transitionTask(req.user, uuidParam(req.params.id), to) });
});

tasksRouter.put('/:id/assignees/:userId', async (req, res) => {
  res.json(await tasks.assignUser(req.user, uuidParam(req.params.id), uuidParam(req.params.userId)));
});

tasksRouter.delete('/:id/assignees/:userId', async (req, res) => {
  res.json(await tasks.unassignUser(req.user, uuidParam(req.params.id), uuidParam(req.params.userId)));
});

tasksRouter.put('/:id/blockers/:blockerId', async (req, res) => {
  res.json(await tasks.addBlocker(req.user, uuidParam(req.params.id), uuidParam(req.params.blockerId)));
});

tasksRouter.delete('/:id/blockers/:blockerId', async (req, res) => {
  res.json(await tasks.removeBlocker(req.user, uuidParam(req.params.id), uuidParam(req.params.blockerId)));
});
