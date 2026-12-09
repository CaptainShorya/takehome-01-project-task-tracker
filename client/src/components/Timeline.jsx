import { Badge, Group, Paper, Stack, Text } from '@mantine/core';
import { PRIORITY_LABELS, STATUS_LABELS } from '@tt/shared';

const FIELD_LABELS = { title: 'title', description: 'description', priority: 'priority', due_date: 'due date' };

function showValue(field, value) {
  if (value === null || value === undefined || value === '') return 'none';
  if (field === 'priority') return PRIORITY_LABELS[value] ?? value;
  return String(value);
}

/** One sentence per history entry. Long text (descriptions) is not repeated in full. */
export function describeEvent(e) {
  switch (e.type) {
    case 'created':
      return 'created the task';
    case 'field_changed':
      return e.field === 'description'
        ? 'edited the description'
        : `changed the ${FIELD_LABELS[e.field]} from "${showValue(e.field, e.oldValue)}" to "${showValue(e.field, e.newValue)}"`;
    case 'status_changed':
      return `moved the task from ${STATUS_LABELS[e.oldValue] ?? e.oldValue} to ${STATUS_LABELS[e.newValue] ?? e.newValue}`;
    case 'assigned':
      return `assigned ${e.newValue?.name ?? 'someone'}`;
    case 'unassigned':
      return e.newValue?.reason === 'removed_from_project'
        ? `unassigned ${e.oldValue?.name ?? 'someone'} (removed from the project)`
        : `unassigned ${e.oldValue?.name ?? 'someone'}`;
    case 'blocker_added':
      return `added blocker ${e.newValue?.ref ?? ''}`;
    case 'blocker_removed':
      return e.newValue?.reason === 'task_deleted'
        ? `removed blocker ${e.oldValue?.ref ?? ''} (that task was deleted)`
        : `removed blocker ${e.oldValue?.ref ?? ''}`;
    case 'deleted':
      return 'deleted the task';
    default:
      return e.type;
  }
}

/** The task's history, oldest first. Comments are shown as a speech box, everything else as one line. */
export default function Timeline({ events }) {
  if (events.length === 0) return <Text c="dimmed">No history yet.</Text>;
  return (
    <Stack gap="xs" component="ol" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label="Task history">
      {events.map((e) => (
        <li key={e.id}>
          {e.type === 'comment' ? (
            <Paper withBorder p="sm">
              <Group gap="xs" mb={4}>
                <Text size="sm" fw={600}>
                  {e.actor.name}
                </Text>
                <Badge size="xs" variant="light">
                  comment
                </Badge>
                <Text size="xs" c="dimmed">
                  {new Date(e.createdAt).toLocaleString()}
                </Text>
              </Group>
              <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                {e.body}
              </Text>
            </Paper>
          ) : (
            <Text size="sm">
              <strong>{e.actor.name}</strong> {describeEvent(e)}{' '}
              <Text span size="xs" c="dimmed">
                · {new Date(e.createdAt).toLocaleString()}
              </Text>
            </Text>
          )}
        </li>
      ))}
    </Stack>
  );
}
