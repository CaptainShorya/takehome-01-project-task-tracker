import { Group, Pill, Select, Stack, Text } from '@mantine/core';
import { useProject } from '../api/projects.js';
import { useAssign, useUnassign } from '../api/tasks.js';
import { ErrorAlert } from './forms.jsx';

/** Shows the assignees, and lets the user add any project member who is not assigned yet. */
export default function AssigneePicker({ task, disabled }) {
  const { data } = useProject(task.project.id);
  const assign = useAssign(task.id);
  const unassign = useUnassign(task.id);
  const assigned = new Set(task.assignees.map((a) => a.id));
  const options = (data?.members ?? []).filter((m) => !assigned.has(m.id)).map((m) => ({ value: m.id, label: m.name }));

  return (
    <Stack gap="xs">
      <Text size="sm" fw={600}>
        Assignees
      </Text>
      <Group gap="xs">
        {task.assignees.length === 0 && (
          <Text size="sm" c="dimmed">
            Nobody is assigned.
          </Text>
        )}
        {task.assignees.map((a) => (
          <Pill
            key={a.id}
            withRemoveButton={!disabled}
            onRemove={() => unassign.mutate(a.id)}
            removeButtonProps={{ 'aria-label': `Unassign ${a.name}` }}
          >
            {a.name}
          </Pill>
        ))}
      </Group>
      <Select
        aria-label="Assign a project member"
        placeholder="Assign someone…"
        data={options}
        value={null}
        searchable
        clearable={false}
        disabled={disabled || options.length === 0}
        nothingFoundMessage="No more project members"
        onChange={(userId) => userId && assign.mutate(userId)}
      />
      <ErrorAlert error={assign.error ?? unassign.error} />
    </Stack>
  );
}
