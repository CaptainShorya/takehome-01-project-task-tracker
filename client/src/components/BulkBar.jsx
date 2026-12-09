import { Button, Group, Paper, Select, Text, TextInput } from '@mantine/core';
import { STATUSES, STATUS_LABELS } from '@tt/shared';
import { useState } from 'react';
import { useMe } from '../api/auth.js';
import { useUsers } from '../api/projects.js';
import { useBulk } from '../api/tasks.js';
import { ErrorAlert } from './forms.jsx';

const ACTIONS = [
  { value: 'transition', label: 'Move to status' },
  { value: 'assign', label: 'Add assignee' },
  { value: 'unassign', label: 'Remove assignee' },
  { value: 'setDueDate', label: 'Set due date' },
  { value: 'clearDueDate', label: 'Clear due date' },
];

/**
 * Appears when tasks are ticked. Applies one action to all of them and hands the per-task
 * outcome to onResult. Managers can pick anyone as the assignee; members can pick themselves.
 */
export default function BulkBar({ taskIds, onResult }) {
  const { data: me } = useMe();
  const users = useUsers(me.role === 'manager');
  const bulk = useBulk();
  const [type, setType] = useState('transition');
  const [status, setStatus] = useState(null);
  const [userId, setUserId] = useState(null);
  const [date, setDate] = useState('');

  const people = me.role === 'manager' ? (users.data ?? []).map((u) => ({ value: u.id, label: u.name })) : [{ value: me.id, label: `${me.name} (me)` }];
  const ready = (type === 'transition' && status) || ((type === 'assign' || type === 'unassign') && userId) || (type === 'setDueDate' && date) || type === 'clearDueDate';

  function apply() {
    const action =
      type === 'transition' ? { type, to: status }
      : type === 'assign' || type === 'unassign' ? { type, userId }
      : { type: 'setDueDate', dueDate: type === 'clearDueDate' ? null : date };
    bulk.mutate({ taskIds, action }, { onSuccess: onResult });
  }

  return (
    <Paper withBorder p="sm" role="region" aria-label="Bulk actions">
      <Group align="flex-end">
        <Text fw={600} mb={6}>
          {taskIds.length} selected
        </Text>
        <Select label="Action" data={ACTIONS} value={type} allowDeselect={false} onChange={setType} w={180} />
        {type === 'transition' && (
          <Select label="Status" data={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} value={status} onChange={setStatus} placeholder="Choose" w={160} />
        )}
        {(type === 'assign' || type === 'unassign') && (
          <Select label="Person" data={people} value={userId} onChange={setUserId} placeholder="Choose" searchable w={200} />
        )}
        {type === 'setDueDate' && <TextInput label="Date" type="date" value={date} onChange={(e) => setDate(e.currentTarget.value)} w={160} />}
        <Button onClick={apply} disabled={!ready} loading={bulk.isPending}>
          Apply to {taskIds.length} {taskIds.length === 1 ? 'task' : 'tasks'}
        </Button>
      </Group>
      <ErrorAlert error={bulk.error} />
    </Paper>
  );
}
