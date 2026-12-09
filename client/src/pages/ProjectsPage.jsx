import { Alert, Badge, Button, Group, Loader, Stack, Switch, Table, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMe } from '../api/auth.js';
import { useProjects } from '../api/projects.js';
import ProjectFormModal from '../components/ProjectFormModal.jsx';

export default function ProjectsPage() {
  const { data: user } = useMe();
  const navigate = useNavigate();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const { data: projects, isLoading, error } = useProjects(includeArchived);

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Projects</Title>
        <Group>
          <Switch label="Show archived" checked={includeArchived} onChange={(e) => setIncludeArchived(e.currentTarget.checked)} />
          {user.role === 'manager' && <Button onClick={() => setCreating(true)}>New project</Button>}
        </Group>
      </Group>

      {isLoading && <Loader aria-label="Loading projects" />}
      {error && <Alert color="red">{error.message}</Alert>}
      {projects?.length === 0 && (
        <Text c="dimmed">
          {user.role === 'manager' ? 'No projects yet. Create the first one.' : "You aren't a member of any project yet. Ask a manager to add you."}
        </Text>
      )}
      {projects?.length > 0 && (
        <Table.ScrollContainer minWidth={600}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Project</Table.Th>
                <Table.Th>Owner</Table.Th>
                <Table.Th>Members</Table.Th>
                <Table.Th>Open tasks</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {projects.map((p) => (
                <Table.Tr key={p.id}>
                  <Table.Td>
                    <Group gap="xs">
                      <Text component={Link} to={`/projects/${p.id}`} fw={600}>
                        {p.key} · {p.name}
                      </Text>
                      {p.archived && <Badge color="gray">Archived</Badge>}
                    </Group>
                  </Table.Td>
                  <Table.Td>{p.owner.name}</Table.Td>
                  <Table.Td>{p.memberCount}</Table.Td>
                  <Table.Td>{p.openTaskCount}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}

      {creating && <ProjectFormModal opened onClose={() => setCreating(false)} onSaved={(p) => navigate(`/projects/${p.id}`)} />}
    </Stack>
  );
}
