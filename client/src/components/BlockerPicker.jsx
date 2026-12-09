import { Group, Pill, Select, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { useAddBlocker, useProjectTasks, useRemoveBlocker } from '../api/tasks.js';
import { StatusBadge } from './badges.jsx';
import { ErrorAlert } from './forms.jsx';

/**
 * "Waiting on" is the list of tasks that must be Done first. This is separate from the status
 * "Blocked", which a person sets by hand.
 */
export default function BlockerPicker({ task, disabled }) {
  const { data } = useProjectTasks(task.project.id, 1, 100);
  const add = useAddBlocker(task.id);
  const remove = useRemoveBlocker(task.id);
  const taken = new Set([task.id, ...task.blockers.map((b) => b.id)]);
  const options = (data?.items ?? []).filter((t) => !taken.has(t.id)).map((t) => ({ value: t.id, label: `${t.ref} ${t.title}` }));

  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>
        Waiting on
      </Text>
      {task.blockers.length === 0 && (
        <Text size="sm" c="dimmed">
          Not waiting on any task.
        </Text>
      )}
      {task.blockers.map((b) => (
        <Group key={b.id} gap="xs">
          <Pill
            withRemoveButton={!disabled}
            onRemove={() => remove.mutate(b.id)}
            removeButtonProps={{ 'aria-label': `Remove blocker ${b.ref}` }}
          >
            <Text component={Link} to={`/tasks/${b.id}`} size="sm" inherit>
              {b.ref} {b.title}
            </Text>
          </Pill>
          <StatusBadge status={b.status} />
        </Group>
      ))}
      <Select
        aria-label="Add a blocker"
        placeholder="Add a task this one waits on…"
        data={options}
        value={null}
        searchable
        disabled={disabled || options.length === 0}
        nothingFoundMessage="No other tasks"
        onChange={(id) => id && add.mutate(id)}
      />
      <ErrorAlert error={add.error ?? remove.error} />
      {task.blocking.length > 0 && (
        <Text size="sm" c="dimmed">
          Blocking: {task.blocking.map((b) => b.ref).join(', ')}
        </Text>
      )}
    </Stack>
  );
}
