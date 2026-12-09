import { Button, Group, Stack, Text, Tooltip } from '@mantine/core';
import { STATUS_LABELS } from '@tt/shared';
import { useTransitionTask } from '../api/tasks.js';
import { ErrorAlert } from './forms.jsx';

const VERBS = { in_progress: 'Move to', in_review: 'Move to', done: 'Move to', blocked: 'Mark as' };

/**
 * One button per move the server says is legal. A move that is legal but currently refused
 * (for example Done while blockers are unfinished) stays visible but disabled, with the reason.
 */
export default function StatusActions({ task }) {
  const move = useTransitionTask(task.id);
  if (task.allowedTransitions.length === 0) return null;

  return (
    <Stack gap="xs">
      <Group gap="xs" aria-label="Change status">
        {task.allowedTransitions.map(({ to, enabled, reason }) => {
          const reopening = task.status === 'done';
          const unblocking = task.status === 'blocked';
          const label = reopening ? 'Reopen' : unblocking ? `Unblock (back to ${STATUS_LABELS[to]})` : `${VERBS[to]} ${STATUS_LABELS[to]}`;
          const button = (
            <Button
              key={to}
              size="xs"
              variant={to === 'blocked' ? 'default' : 'filled'}
              color={to === 'blocked' ? 'red' : undefined}
              disabled={!enabled || move.isPending}
              data-disabled={!enabled || undefined}
              onClick={() => move.mutate(to)}
            >
              {label}
            </Button>
          );
          return enabled ? (
            button
          ) : (
            <Tooltip key={to} label={reason} multiline w={280} withArrow>
              <span>{button}</span>
            </Tooltip>
          );
        })}
      </Group>
      {task.allowedTransitions.filter((t) => !t.enabled && t.reason).map((t) => (
        <Text key={t.to} size="xs" c="dimmed">
          {STATUS_LABELS[t.to]} unavailable: {t.reason}
        </Text>
      ))}
      <ErrorAlert error={move.error} />
    </Stack>
  );
}
