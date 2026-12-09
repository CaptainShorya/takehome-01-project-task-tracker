import { Router } from 'express';
import { ERROR_CODES, STATUSES, commentSchema, updateTaskSchema } from '@tt/shared';
import { requireAuth } from '../auth/requireAuth.js';
import { AppError } from '../errors.js';
import { requireManager, uuidParam } from '../policies/access.js';
import * as tasks from '../services/tasks.js';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

function validationError(path, message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, 'Some fields are invalid.', [{ path, message }]);
}

function positiveInt(value, fallback, path, max) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || (max && n > max)) throw validationError(path, 'Must be a whole number of 1 or more');
  return n;
}

// GET /api/tasks?projectId=a,b&includeArchived=true&page=1&pageSize=25
tasksRouter.get('/', async (req, res) => {
  const projectIds = String(req.query.projectId ?? '').split(',').filter(Boolean);
  if (projectIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) throw validationError('projectId', 'Not a valid id');
  res.json(
    await tasks.listTasks(req.user, {
      projectIds,
      includeArchived: req.query.includeArchived === 'true',
      page: positiveInt(req.query.page, 1, 'page'),
      pageSize: positiveInt(req.query.pageSize, 25, 'pageSize', 100),
    }),
  );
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
