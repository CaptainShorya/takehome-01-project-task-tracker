import { Alert, Anchor, Button, Loader, Stack, Table, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { useAlerts, useDismissAlert } from '../api/dashboard.js';
import { PriorityBadge, StatusBadge } from '../components/badges.jsx';

/** Overdue tasks you can see and have not dismissed. Only people assigned to a task can dismiss it. */
export default function AlertsPage() {
  const { data, isLoading, error } = useAlerts();
  const dismiss = useDismissAlert();

  return (
    <Stack>
      <Title order={2}>Alerts</Title>
      <Text size="sm" c="dimmed">
        Tasks past their due date and not done. Dismissing hides an alert for you only, until the task's due date changes.
      </Text>
      {isLoading && <Loader aria-label="Loading alerts" />}
      {error && <Alert color="red">{error.message}</Alert>}
      {dismiss.error && <Alert color="red">{dismiss.error.message}</Alert>}
      {data && data.items.length === 0 && <Text c="dimmed">No overdue tasks. Nothing needs your attention.</Text>}
      {data && data.items.length > 0 && (
        <Table.ScrollContainer minWidth={800}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Ref</Table.Th><Table.Th>Title</Table.Th><Table.Th>Status</Table.Th><Table.Th>Priority</Table.Th>
                <Table.Th>Due</Table.Th><Table.Th>Overdue by</Table.Th><Table.Th>Assignees</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.items.map(({ task, daysOverdue, canDismiss }) => (
                <Table.Tr key={task.id}>
                  <Table.Td><Anchor component={Link} to={`/tasks/${task.id}`}>{task.ref}</Anchor></Table.Td>
                  <Table.Td>{task.title}</Table.Td>
                  <Table.Td><StatusBadge status={task.status} /></Table.Td>
                  <Table.Td><PriorityBadge priority={task.priority} /></Table.Td>
                  <Table.Td>{task.dueDate}</Table.Td>
                  <Table.Td c="red">{daysOverdue} {daysOverdue === 1 ? 'day' : 'days'}</Table.Td>
                  <Table.Td>{task.assignees.length ? task.assignees.map((a) => a.name).join(', ') : <Text span c="dimmed">Unassigned</Text>}</Table.Td>
                  <Table.Td>
                    {canDismiss ? (
                      <Button size="xs" variant="default" loading={dismiss.isPending && dismiss.variables === task.id} onClick={() => dismiss.mutate(task.id)} aria-label={`Dismiss alert for ${task.ref}`}>
                        Dismiss
                      </Button>
                    ) : (
                      <Text size="xs" c="dimmed">Only assignees can dismiss</Text>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}
