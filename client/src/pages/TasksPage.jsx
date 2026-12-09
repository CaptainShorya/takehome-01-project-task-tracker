import { Alert, Checkbox, Group, Loader, Pagination, Stack, Table, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useTaskList } from '../api/tasks.js';
import { PriorityBadge, StatusBadge } from '../components/badges.jsx';
import BulkBar from '../components/BulkBar.jsx';
import BulkResults from '../components/BulkResults.jsx';
import FilterBar from '../components/FilterBar.jsx';

/**
 * The task list for every project the user can see. "My tasks" is the same page with the
 * assignee fixed to the signed-in user. Search, filters, sort and page all live in the URL.
 */
export default function TasksPage({ mine = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = new URLSearchParams(searchParams);
  if (mine) params.set('assignee', 'me');
  const queryString = params.toString();

  const { data, isLoading, error } = useTaskList(queryString);
  const [selected, setSelected] = useState(new Set());
  const [result, setResult] = useState(null);

  // A different page or filter means a different set of rows: start the selection again.
  useEffect(() => setSelected(new Set()), [queryString]);

  function change(changes) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === '' || value === null || value === undefined) next.delete(key);
          else next.set(key, value);
        }
        if (!('page' in changes)) next.delete('page'); // any filter change goes back to page 1
        return next;
      },
      { replace: true },
    );
  }

  const exportParams = new URLSearchParams(params);
  exportParams.delete('page');
  exportParams.delete('pageSize');
  const items = data?.items ?? [];
  const page = Number(params.get('page') ?? 1);
  const allTicked = items.length > 0 && items.every((t) => selected.has(t.id));
  const toggle = (id) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Stack>
      <Title order={2}>{mine ? 'My tasks' : 'Tasks'}</Title>
      <FilterBar params={params} onChange={change} showAssignee={!mine} exportHref={`/api/tasks/export.csv?${exportParams}`} />

      {selected.size > 0 && <BulkBar taskIds={[...selected]} onResult={(r) => { setResult(r); setSelected(new Set()); }} />}

      {isLoading && <Loader aria-label="Loading tasks" />}
      {error && <Alert color="red">{error.message}</Alert>}
      {data && (
        <Text size="sm" c="dimmed" aria-live="polite">
          {data.total} {data.total === 1 ? 'task' : 'tasks'}
        </Text>
      )}
      {data && items.length === 0 && <Text c="dimmed">{params.size > 0 && !(mine && params.size === 1) ? 'No tasks match these filters.' : mine ? 'Nothing is assigned to you.' : 'No tasks yet.'}</Text>}
      {items.length > 0 && (
        <Table.ScrollContainer minWidth={760}>
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={36}>
                  <Checkbox aria-label="Select all tasks on this page" checked={allTicked} indeterminate={selected.size > 0 && !allTicked} onChange={() => setSelected(allTicked ? new Set() : new Set(items.map((t) => t.id)))} />
                </Table.Th>
                <Table.Th>Ref</Table.Th>
                <Table.Th>Title</Table.Th>
                <Table.Th>Project</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Priority</Table.Th>
                <Table.Th>Due</Table.Th>
                <Table.Th>Assignees</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((t) => (
                <Table.Tr key={t.id} bg={selected.has(t.id) ? 'var(--mantine-primary-color-light)' : undefined}>
                  <Table.Td>
                    <Checkbox aria-label={`Select ${t.ref}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
                  </Table.Td>
                  <Table.Td>{t.ref}</Table.Td>
                  <Table.Td>
                    <Text component={Link} to={`/tasks/${t.id}`} fw={500}>
                      {t.title}
                    </Text>
                  </Table.Td>
                  <Table.Td>{t.project.name}</Table.Td>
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
        <Group>
          <Pagination total={Math.ceil(data.total / data.pageSize)} value={page} onChange={(p) => change({ page: p === 1 ? '' : String(p) })} />
        </Group>
      )}
      <BulkResults result={result} onClose={() => setResult(null)} />
    </Stack>
  );
}
