// Zod schemas: the same rules validate a form in the browser and the request on the server.
// The server is the one that enforces them. The browser only uses them to show errors early.
import { z } from 'zod';
import { PRIORITIES, STATUSES } from './enums.js';

export const loginSchema = z.object({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .min(1, 'Email is required')
    .max(254, 'Email is too long')
    .email('Enter a valid email address'),
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required')
    .max(200, 'Password is too long'),
});

// ---- Projects ----

const dateOnly = z
  .string({ error: 'Enter a date as YYYY-MM-DD' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date as YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'That is not a real calendar date');

const projectKey = z
  .string({ error: 'Key is required' })
  .trim()
  .toUpperCase() // typed "acme" is stored as "ACME"
  .regex(/^[A-Z][A-Z0-9]{1,9}$/, 'Key must be 2-10 letters or digits and start with a letter');
const projectName = z.string({ error: 'Name is required' }).trim().min(1, 'Name is required').max(100, 'Name must be 100 characters or fewer');
const projectDescription = z.string().max(2000, 'Description must be 2000 characters or fewer');
const uuid = z.string({ error: 'Required' }).uuid('Not a valid id');

export const createProjectSchema = z.object({
  key: projectKey,
  name: projectName,
  description: projectDescription.default(''),
  ownerId: uuid,
});

export const updateProjectSchema = z
  .object({
    key: projectKey,
    name: projectName,
    description: projectDescription,
    ownerId: uuid,
  })
  .partial();

export const addMemberSchema = z.object({ userId: uuid });

// ---- Tasks ----

const taskTitle = z.string({ error: 'Title is required' }).trim().min(1, 'Title is required').max(200, 'Title must be 200 characters or fewer');
const taskDescription = z.string().max(10000, 'Description must be 10000 characters or fewer');
const taskPriority = z.enum(PRIORITIES, { error: 'Choose low, medium, high or urgent' });

export const createTaskSchema = z.object({
  title: taskTitle,
  description: taskDescription.default(''),
  priority: taskPriority.default('medium'),
  dueDate: dateOnly.nullable().default(null),
});

export const updateTaskSchema = z
  .object({
    title: taskTitle,
    description: taskDescription,
    priority: taskPriority,
    dueDate: dateOnly.nullable(),
  })
  .partial();

export const commentSchema = z.object({
  body: z.string({ error: 'Comment is required' }).trim().min(1, 'Comment is required').max(5000, 'Comment must be 5000 characters or fewer'),
});

// ---- Finding tasks (docs/spec.md section 10.5) ----

/** "a,b,c" in a query string -> ['a','b','c'], each checked against `item`. */
const csvList = (item) =>
  z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(item).max(50)).default([]);
const flag = z.preprocess((v) => (v === undefined ? undefined : v === 'true'), z.boolean().optional());
const wholeNumber = (max) =>
  z.preprocess((v) => (v === undefined ? undefined : Number(v)), z.number().int().min(1, 'Must be a whole number of 1 or more').max(max));

export const SORT_FIELDS = Object.freeze(['dueDate', 'priority', 'updatedAt']);
const DEFAULT_ORDER = { dueDate: 'asc', priority: 'desc', updatedAt: 'desc' };

export const listQuerySchema = z
  .object({
    q: z.string().trim().max(200, 'Search text is too long').default(''),
    projectId: csvList(uuid),
    status: csvList(z.enum(STATUSES)),
    priority: csvList(z.enum(PRIORITIES)),
    assignee: z.union([z.literal('me'), z.literal('none'), uuid]).optional(),
    overdue: flag,
    dueFrom: dateOnly.optional(), // due on or after this date (dashboard drill-down)
    dueTo: dateOnly.optional(), // due on or before this date
    completedFrom: dateOnly.optional(), // completed on or after this local date
    completedTo: dateOnly.optional(), // completed on or before this local date
    includeArchived: flag,
    sort: z.enum(SORT_FIELDS, { error: `Sort by one of: ${SORT_FIELDS.join(', ')}` }).default('updatedAt'),
    order: z.enum(['asc', 'desc']).optional(),
    page: wholeNumber(1_000_000).default(1),
    pageSize: wholeNumber(100).default(25),
  })
  .transform((v) => ({ ...v, order: v.order ?? DEFAULT_ORDER[v.sort] }));

// ---- Bulk actions ----

export const bulkSchema = z.object({
  taskIds: z.array(uuid).min(1, 'Choose at least one task').max(100, 'At most 100 tasks at a time'),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('transition'), to: z.enum(STATUSES) }),
    z.object({ type: z.literal('assign'), userId: uuid }),
    z.object({ type: z.literal('unassign'), userId: uuid }),
    z.object({ type: z.literal('setDueDate'), dueDate: dateOnly.nullable() }),
  ]),
});
