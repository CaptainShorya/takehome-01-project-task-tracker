// The only place that writes to task_events (docs/spec.md §8.6). Call it inside the same
// transaction as the change it describes, so a change and its history entry succeed or fail together.

/**
 * @param {import('pg').PoolClient} tx
 * @param {{taskId: string, actorId: string, type: string, field?: string, oldValue?: unknown, newValue?: unknown, body?: string}} event
 */
export async function recordEvent(tx, { taskId, actorId, type, field = null, oldValue, newValue, body = null }) {
  const { rows } = await tx.query(
    `INSERT INTO task_events (task_id, actor_id, type, field, old_value, new_value, body)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
     RETURNING id, created_at`,
    [
      taskId,
      actorId,
      type,
      field,
      oldValue === undefined ? null : JSON.stringify(oldValue),
      newValue === undefined ? null : JSON.stringify(newValue),
      body,
    ],
  );
  // "Last updated" means "last activity", so every event moves it (comments included).
  await tx.query('UPDATE tasks SET updated_at = now() WHERE id = $1', [taskId]);
  return rows[0];
}

export const userSnapshot = (user) => ({ userId: user.id, name: user.name });
export const taskSnapshot = (task) => ({ taskId: task.id, ref: task.ref, title: task.title });
