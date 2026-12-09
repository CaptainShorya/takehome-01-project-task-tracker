import { Badge } from '@mantine/core';
import { PRIORITY_LABELS, STATUS_LABELS } from '@tt/shared';

const STATUS_COLORS = { backlog: 'gray', in_progress: 'blue', in_review: 'violet', blocked: 'red', done: 'green' };
const PRIORITY_COLORS = { low: 'gray', medium: 'blue', high: 'orange', urgent: 'red' };

export const StatusBadge = ({ status }) => (
  <Badge variant="light" color={STATUS_COLORS[status]}>
    {STATUS_LABELS[status]}
  </Badge>
);

export const PriorityBadge = ({ priority }) => (
  <Badge variant="outline" color={PRIORITY_COLORS[priority]}>
    {PRIORITY_LABELS[priority]}
  </Badge>
);
