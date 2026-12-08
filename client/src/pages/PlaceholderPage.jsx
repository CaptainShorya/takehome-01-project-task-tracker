import { Stack, Text, Title } from '@mantine/core';

/** Temporary page for screens that are planned but not built yet (see docs/spec.md §15). */
export default function PlaceholderPage({ title, session }) {
  return (
    <Stack>
      <Title order={2}>{title}</Title>
      <Text c="dimmed">Not built yet: planned for session {session}.</Text>
    </Stack>
  );
}
