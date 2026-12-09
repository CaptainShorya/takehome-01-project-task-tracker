// Zod schemas: the same rules validate a form in the browser and the request on the server.
// The server is the one that enforces them. The browser only uses them to show errors early.
import { z } from 'zod';
import { PRIORITIES } from './enums.js';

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
