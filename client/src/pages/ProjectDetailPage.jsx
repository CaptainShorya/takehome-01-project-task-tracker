import { Alert, Badge, Button, Group, Loader, Pagination, Select, Stack, Table, Tabs, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMe } from '../api/auth.js';
import { useAddMember, useArchiveProject, useProject, useRemoveMember, useRestoreProject, useUsers } from '../api/projects.js';
import { useProjectTasks } from '../api/tasks.js';
import { PriorityBadge, StatusBadge } from '../components/badges.jsx';
import { ConfirmModal, ErrorAlert } from '../components/forms.jsx';
import ProjectFormModal from '../components/ProjectFormModal.jsx';
import TaskFormModal from '../components/TaskFormModal.jsx';

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const { data: user } = useMe();
  const { data, isLoading, error } = useProject(projectId);
  const [editing, setEditing] = useState(false);
  const archive = useArchiveProject(projectId);
  const restore = useRestoreProject(projectId);
  const isManager = user.role === 'manager';

  if (isLoading) return <Loader aria-label="Loading project" />;
  if (error) {
    return (
      <Stack>
        <Alert color="red">{error.status === 404 ? "This project doesn't exist, or you don't have access to it." : error.message}</Alert>
        <Text component={Link} to="/projects">
          ← Back to projects
        </Text>
      </Stack>
    );
  }
  const { project, members } = data;

  return (
    <Stack>
      <Text component={Link} to="/projects" size="sm">
        ← Projects
      </Text>
      <Group justify="space-between" align="flex-start">
        <Stack gap={4}>
          <Group>
            <Title order={2}>
              {project.key} · {project.name}
            </Title>
            {project.archived && <Badge color="gray">Archived</Badge>}
          </Group>
          <Text c="dimmed" style={{ whiteSpace: 'pre-wrap' }}>
            {project.description || 'No description.'}
          </Text>
          <Text size="sm">Owner: {project.owner.name}</Text>
        </Stack>
        {isManager && (
          <Group>
            <Button variant="default" onClick={() => setEditing(true)} disabled={project.archived}>
              Edit
            </Button>
            {project.archived ? (
              <Button onClick={() => restore.mutate()} loading={restore.isPending}>
                Restore
              </Button>
            ) : (
              <Button variant="default" color="red" onClick={() => archive.mutate()} loading={archive.isPending}>
                Archive
              </Button>
            )}
          </Group>
        )}
      </Group>
      <ErrorAlert error={archive.error ?? restore.error} />
      {project.archived && (
        <Alert color="gray">This project is archived. It is read-only until a manager restores it.</Alert>
      )}

      <Tabs defaultValue="tasks" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="tasks">Tasks</Tabs.Tab>
          <Tabs.Tab value="members">Members ({members.length})</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="tasks" pt="md">
          <TasksTab project={project} />
        </Tabs.Panel>
        <Tabs.Panel value="members" pt="md">
          <MembersTab project={project} members={members} isManager={isManager} />
        </Tabs.Panel>
      </Tabs>

      {editing && <ProjectFormModal opened onClose={() => setEditing(false)} project={project} />}
    </Stack>
  );
}

function TasksTab({ project }) {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error } = useProjectTasks(project.id, page);

  return (
    <Stack>
      <Group justify="flex-end">
        <Button onClick={() => setCreating(true)} disabled={project.archived}>
          New task
        </Button>
      </Group>
      {isLoading && <Loader aria-label="Loading tasks" />}
      {error && <Alert color="red">{error.message}</Alert>}
      {data?.items.length === 0 && <Text c="dimmed">No tasks yet.</Text>}
      {data?.items.length > 0 && (
        <Table.ScrollContainer minWidth={640}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Ref</Table.Th>
                <Table.Th>Title</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Priority</Table.Th>
                <Table.Th>Due</Table.Th>
                <Table.Th>Assignees</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.items.map((t) => (
                <Table.Tr key={t.id}>
                  <Table.Td>{t.ref}</Table.Td>
                  <Table.Td>
                    <Text component={Link} to={`/tasks/${t.id}`} fw={500}>
                      {t.title}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <StatusBadge status={t.status} />
                  </Table.Td>
                  <Table.Td>
                    <PriorityBadge priority={t.priority} />
                  </Table.Td>
                  <Table.Td>{t.dueDate ?? '—'}</Table.Td>
                  <Table.Td>{t.assignees.map((a) => a.name).join(', ') || '—'}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {data && data.total > data.pageSize && (
        <Pagination total={Math.ceil(data.total / data.pageSize)} value={page} onChange={setPage} />
      )}
      {creating && <TaskFormModal opened onClose={() => setCreating(false)} projectId={project.id} />}
    </Stack>
  );
}

function MembersTab({ project, members, isManager }) {
  const users = useUsers(isManager);
  const add = useAddMember(project.id);
  const remove = useRemoveMember(project.id);
  const [toAdd, setToAdd] = useState(null);
  const [toRemove, setToRemove] = useState(null);

  const memberIds = new Set(members.map((m) => m.id));
  const candidates = (users.data ?? []).filter((u) => !memberIds.has(u.id));

  return (
    <Stack>
      {isManager && !project.archived && (
        <Group align="flex-end">
          <Select
            label="Add a member"
            placeholder="Choose a user"
            searchable
            data={candidates.map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }))}
            value={toAdd}
            onChange={setToAdd}
            w={320}
          />
          <Button disabled={!toAdd} loading={add.isPending} onClick={() => add.mutate(toAdd, { onSuccess: () => setToAdd(null) })}>
            Add
          </Button>
        </Group>
      )}
      <ErrorAlert error={add.error} />
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            {isManager && <Table.Th>Email</Table.Th>}
            <Table.Th>Role</Table.Th>
            {isManager && <Table.Th />}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {members.map((m) => (
            <Table.Tr key={m.id}>
              <Table.Td>
                {m.name} {m.isOwner && <Badge size="xs">owner</Badge>}
              </Table.Td>
              {isManager && <Table.Td>{m.email}</Table.Td>}
              <Table.Td>{m.role}</Table.Td>
              {isManager && (
                <Table.Td>
                  {!m.isOwner && !project.archived && (
                    <Button size="xs" variant="subtle" color="red" onClick={() => setToRemove(m)}>
                      Remove
                    </Button>
                  )}
                </Table.Td>
              )}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <ConfirmModal
        opened={toRemove !== null}
        onClose={() => {
          setToRemove(null);
          remove.reset();
        }}
        title="Remove member"
        confirmLabel="Remove"
        loading={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate(toRemove.id, { onSuccess: () => setToRemove(null) })}
      >
        Remove {toRemove?.name} from this project? Any tasks assigned to them here will be unassigned, and that is recorded in each task's history.
      </ConfirmModal>
    </Stack>
  );
}
