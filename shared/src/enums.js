// Fixed value lists. These must match the PostgreSQL enum types in
// server/src/db/migrations/001_initial_schema.sql.

export const ROLES = Object.freeze(['manager', 'member']);

export const STATUSES = Object.freeze(['backlog', 'in_progress', 'in_review', 'blocked', 'done']);

export const STATUS_LABELS = Object.freeze({
  backlog: 'Backlog',
  in_progress: 'In Progress',
  in_review: 'In Review',
  blocked: 'Blocked',
  done: 'Done',
});

// Order matters: lowest to highest. The database enum is declared in the same order,
// so ORDER BY priority sorts correctly.
export const PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent']);

export const PRIORITY_LABELS = Object.freeze({
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
});
