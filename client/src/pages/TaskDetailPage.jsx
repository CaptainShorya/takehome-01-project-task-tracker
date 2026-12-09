import { Alert, Badge, Button, Group, Loader, Paper, Stack, Text, Textarea, Title } from '@mantine/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMe } from '../api/auth.js';
import { useAddComment, useDeleteTask, useTask, useTimeline } from '../api/tasks.js';
import { PriorityBadge, StatusBadge } from '../components/badges.jsx';
import { ConfirmModal, ErrorAlert } from '../components/forms.jsx';
import AssigneePicker from '../components/AssigneePicker.jsx';
import BlockerPicker from '../components/BlockerPicker.jsx';
import StatusActions from '../components/StatusActions.jsx';
import TaskFormModal from '../components/TaskFormModal.jsx';
import Timeline from '../components/Timeline.jsx';

export default function TaskDetailPage() {
  const { taskId } = useParams();
  const { data: user } = useMe();
  const navigate = useNavigate();
  const { data: task, isLoading, error } = useTask(taskId);
  const timeline = useTimeline(taskId);
  const remove = useDeleteTask(taskId);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (isLoading) return <Loader aria-label="Loading task" />;
  if (error) {
    return (
      <Stack>
        <Alert color="red">{error.status === 404 ? "This task doesn't exist, or you don't have access to it." : error.message}</Alert>
        <Text component={Link} to="/projects">
          ← Back to projects
        </Text>
      </Stack>
    );
  }
  const readOnly = task.project.archived;

  return (
    <Stack>
      <Text component={Link} to={`/projects/${task.project.id}`} size="sm">
        ← {task.project.key} · {task.project.name}
      </Text>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={4}>
          <Text c="dimmed" size="sm">
            {task.ref}
          </Text>
          <Title order={2}>{task.title}</Title>
          <Group gap="xs">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {readOnly && <Badge color="gray">Project archived</Badge>}
          </Group>
        </Stack>
        <Group>
          <Button variant="default" onClick={() => setEditing(true)} disabled={readOnly}>
            Edit
          </Button>
          {user.role === 'manager' && (
            <Button variant="default" color="red" onClick={() => setConfirmingDelete(true)} disabled={readOnly}>
              Delete
            </Button>
          )}
        </Group>
      </Group>

      <Paper withBorder p="md">
        <Text style={{ whiteSpace: 'pre-wrap' }}>{task.description || <Text span c="dimmed">No description.</Text>}</Text>
      </Paper>
      <StatusActions task={task} />
      <Group gap="xl">
        <Text size="sm">Due: {task.dueDate ?? 'not set'}</Text>
        <Text size="sm">Created: {new Date(task.createdAt).toLocaleDateString()}</Text>
      </Group>
      <Group align="flex-start" grow>
        <AssigneePicker task={task} disabled={readOnly} />
        <BlockerPicker task={task} disabled={readOnly} />
      </Group>

      <Title order={3}>History</Title>
      {timeline.isLoading && <Loader size="sm" />}
      {timeline.data && <Timeline events={timeline.data} />}
      <CommentForm taskId={taskId} disabled={readOnly} />

      {editing && <TaskFormModal opened onClose={() => setEditing(false)} task={task} />}
      <ConfirmModal
        opened={confirmingDelete}
        onClose={() => {
          setConfirmingDelete(false);
          remove.reset();
        }}
        title="Delete task"
        confirmLabel="Delete task"
        loading={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate(`/projects/${task.project.id}`) })}
      >
        Delete {task.ref}? It will disappear from every list. Its history is kept.
      </ConfirmModal>
    </Stack>
  );
}

function CommentForm({ taskId, disabled }) {
  const add = useAddComment(taskId);
  const [body, setBody] = useState('');

  function submit(event) {
    event.preventDefault();
    add.mutate(body, { onSuccess: () => setBody('') });
  }

  return (
    <form onSubmit={submit}>
      <Stack gap="xs">
        <Textarea
          label="Add a comment"
          value={body}
          onChange={(e) => setBody(e.currentTarget.value)}
          autosize
          minRows={2}
          maxLength={5000}
          disabled={disabled}
        />
        <ErrorAlert error={add.error} />
        <Group>
          <Button type="submit" disabled={disabled || body.trim() === ''} loading={add.isPending}>
            Comment
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
