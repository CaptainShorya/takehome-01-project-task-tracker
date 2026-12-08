import { Stack, Text, Title } from '@mantine/core';
import { useMe } from '../api/auth.js';

export default function DashboardPage() {
  const { data: user } = useMe();
  return (
    <Stack>
      <Title order={2}>Dashboard</Title>
      <Text>
        Signed in as <strong>{user.name}</strong> ({user.role}).
      </Text>
      <Text c="dimmed">Headline numbers, breakdowns and the 8-week chart arrive in session 5.</Text>
    </Stack>
  );
}
