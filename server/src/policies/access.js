// "Who can see what" lives here and nowhere else (docs/spec.md §8.1).
//   managers      -> every project
//   members       -> only projects they belong to
// Every project and task read builds its WHERE clause from projectVisibility(), so a new
// endpoint cannot forget the rule. Tasks that were soft-deleted are never visible.
import { forbidden, notFound } from '../errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id in a URL that is not a UUID can't match anything, so answer 404 rather than a database error. */
export function uuidParam(value) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw notFound();
  return value;
}

export const isManager = (user) => user.role === 'manager';

/** Express middleware: 403 unless the signed-in user is a manager. Use after requireAuth. */
export function requireManager(req, res, next) {
  if (!isManager(req.user)) throw forbidden('Only managers can do that.');
  next();
}

/**
 * SQL condition for "this project row is visible to the user".
 * @param {{id: string, role: string}} user
 * @param {string} alias  the alias of the projects table in the query (e.g. 'p')
 * @param {unknown[]} params  the query's parameter list; a value may be appended to it
 */
export function projectVisibility(user, alias, params) {
  if (isManager(user)) return 'TRUE';
  params.push(user.id);
  return `EXISTS (SELECT 1 FROM project_members vm WHERE vm.project_id = ${alias}.id AND vm.user_id = $${params.length})`;
}
