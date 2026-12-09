import { Router } from 'express';
import { addMemberSchema, createProjectSchema, createTaskSchema, updateProjectSchema } from '@tt/shared';
import { requireAuth } from '../auth/requireAuth.js';
import { requireManager, uuidParam } from '../policies/access.js';
import * as projects from '../services/projects.js';
import { createTask } from '../services/tasks.js';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

projectsRouter.get('/', async (req, res) => {
  const items = await projects.listProjects(req.user, { includeArchived: req.query.includeArchived === 'true' });
  res.json({ items });
});

projectsRouter.post('/', requireManager, async (req, res) => {
  const input = createProjectSchema.parse(req.body ?? {});
  res.status(201).json({ project: await projects.createProject(req.user, input) });
});

projectsRouter.get('/:id', async (req, res) => {
  const id = uuidParam(req.params.id);
  const project = await projects.getProject(req.user, id);
  res.json({ project, members: await projects.listMembers(req.user, id) });
});

projectsRouter.patch('/:id', requireManager, async (req, res) => {
  const changes = updateProjectSchema.parse(req.body ?? {});
  res.json({ project: await projects.updateProject(req.user, uuidParam(req.params.id), changes) });
});

projectsRouter.post('/:id/archive', requireManager, async (req, res) => {
  res.json({ project: await projects.archiveProject(req.user, uuidParam(req.params.id)) });
});

projectsRouter.post('/:id/restore', requireManager, async (req, res) => {
  res.json({ project: await projects.restoreProject(req.user, uuidParam(req.params.id)) });
});

projectsRouter.get('/:id/members', async (req, res) => {
  res.json({ items: await projects.listMembers(req.user, uuidParam(req.params.id)) });
});

projectsRouter.post('/:id/members', requireManager, async (req, res) => {
  const { userId } = addMemberSchema.parse(req.body ?? {});
  res.json(await projects.addMember(req.user, uuidParam(req.params.id), userId));
});

projectsRouter.delete('/:id/members/:userId', requireManager, async (req, res) => {
  res.json(await projects.removeMember(req.user, uuidParam(req.params.id), uuidParam(req.params.userId)));
});

// Creating a task: any user who can see the (active) project.
projectsRouter.post('/:id/tasks', async (req, res) => {
  const input = createTaskSchema.parse(req.body ?? {});
  res.status(201).json({ task: await createTask(req.user, uuidParam(req.params.id), input) });
});
