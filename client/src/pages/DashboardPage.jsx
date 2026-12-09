import { Alert, Anchor, Card, Group, Loader, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core';
import { STATUS_LABELS, STATUSES } from '@tt/shared';
import { Link } from 'react-router';
import { useDashboard } from '../api/dashboard.js';

const OPEN_STATUSES = STATUSES.filter((s) => s !== 'done').join(',');

/** "2026-12-07" -> "Dec 7". The date is a plain calendar date, so no timezone conversion is wanted. */
const shortDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

function Tile({ label, value, to, color, hint }) {
  return (
    <Card withBorder padding="md" component={Link} to={to} aria-label={`${label}: ${value}. Show these tasks.`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <Text size="sm" c="dimmed">{label}</Text>
      <Text fz={34} fw={700} c={color} lh={1.2}>{value}</Text>
      {hint && <Text size="xs" c="dimmed">{hint}</Text>}
    </Card>
  );
}

/** Completions per week as bars. Each bar links to the tasks completed in that week. */
function WeeklyChart({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const BAR_AREA = 140;
  return (
    <Group align="flex-end" wrap="nowrap" gap="xs" role="list" aria-label="Tasks completed per week, last 8 weeks">
      {weeks.map((w, i) => {
        const end = new Date(`${w.weekStart}T00:00:00Z`);
        end.setUTCDate(end.getUTCDate() + 6);
        const to = `/tasks?status=done&completedFrom=${w.weekStart}&completedTo=${end.toISOString().slice(0, 10)}`;
        const isCurrent = i === weeks.length - 1;
        return (
          <Anchor key={w.weekStart} component={Link} to={to} role="listitem" underline="never" c="inherit" style={{ flex: 1, textAlign: 'center' }}
            aria-label={`Week of ${shortDate(w.weekStart)}: ${w.count} completed`}>
            <Text size="sm" fw={600}>{w.count}</Text>
            <div style={{ height: BAR_AREA, display: 'flex', alignItems: 'flex-end' }}>
              <div style={{ width: '100%', height: Math.max(w.count > 0 ? 4 : 1, (w.count / max) * BAR_AREA), background: w.count > 0 ? (isCurrent ? 'var(--mantine-color-blue-6)' : 'var(--mantine-color-blue-3)') : 'var(--mantine-color-gray-4)', borderRadius: 3 }} />
            </div>
            <Text size="xs" c="dimmed">{shortDate(w.weekStart)}</Text>
          </Anchor>
        );
      })}
    </Group>
  );
}

export default function DashboardPage() {
  const { data, isLoading, error } = useDashboard();
  if (isLoading) return <Loader aria-label="Loading dashboard" />;
  if (error) return <Alert color="red">{error.message}</Alert>;

  const { headline: h, asOf, weekStart, weekEnd } = data;
  const link = (params) => `/tasks?${new URLSearchParams(params)}`;

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>Dashboard</Title>
        <Text size="sm" c="dimmed">As of {shortDate(asOf)}. This week is {shortDate(weekStart)} to {shortDate(weekEnd)} (Monday to Sunday). Archived projects are not counted.</Text>
      </div>

      <SimpleGrid cols={{ base: 2, md: 4 }}>
        <Tile label="Open" value={h.open} to={link({ status: OPEN_STATUSES })} hint="Everything not done, Blocked included" />
        <Tile label="Overdue" value={h.overdue} color={h.overdue > 0 ? 'red' : undefined} to={link({ overdue: 'true' })} hint="Due before today, not done" />
        <Tile label="Due this week" value={h.dueThisWeek} to={link({ status: OPEN_STATUSES, dueFrom: asOf, dueTo: weekEnd })} hint="Today to Sunday, not yet overdue" />
        <Tile label="Completed this week" value={h.completedThisWeek} color="green" to={link({ status: 'done', completedFrom: weekStart })} hint="Done since Monday" />
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <Card withBorder>
          <Title order={4} mb="xs">Tasks by status</Title>
          <Table>
            <Table.Tbody>
              {data.byStatus.map((s) => (
                <Table.Tr key={s.status}>
                  <Table.Td><Anchor component={Link} to={link({ status: s.status })}>{STATUS_LABELS[s.status]}</Anchor></Table.Td>
                  <Table.Td ta="right">{s.count}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>

        <Card withBorder>
          <Title order={4} mb="xs">Completed per week</Title>
          <WeeklyChart weeks={data.completionsByWeek} />
        </Card>
      </SimpleGrid>

      <Card withBorder>
        <Title order={4}>Who has what</Title>
        <Text size="sm" c="dimmed" mb="xs">Open and overdue tasks per person, busiest first. A task with two people on it counts once for each of them.</Text>
        <Table.ScrollContainer minWidth={260}>
          <Table>
            <Table.Thead>
              <Table.Tr><Table.Th>Person</Table.Th><Table.Th ta="right">Open</Table.Th><Table.Th ta="right">Overdue</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.byAssignee.map((row) => {
                const who = row.user ? row.user.id : 'none';
                return (
                  <Table.Tr key={who}>
                    <Table.Td>{row.user ? row.user.name : <em>Unassigned</em>}</Table.Td>
                    <Table.Td ta="right">{row.open > 0 ? <Anchor component={Link} to={link({ assignee: who, status: OPEN_STATUSES })}>{row.open}</Anchor> : 0}</Table.Td>
                    <Table.Td ta="right">{row.overdue > 0 ? <Anchor c="red" component={Link} to={link({ assignee: who, overdue: 'true' })}>{row.overdue}</Anchor> : 0}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Card>
    </Stack>
  );
}
