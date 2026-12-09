import { Badge, Button, Group, Modal, Table, Text } from '@mantine/core';

const COLORS = { updated: 'green', unchanged: 'gray', rejected: 'red' };

/** What a bulk action did to each task: updated, unchanged (nothing to do) or rejected (with why). */
export default function BulkResults({ result, onClose }) {
  if (!result) return null;
  const { summary, results } = result;
  return (
    <Modal opened onClose={onClose} title="Bulk action finished" size="xl">
      <Text mb="sm">
        {summary.updated} updated, {summary.unchanged} unchanged, {summary.rejected} rejected.
      </Text>
      <Table.ScrollContainer minWidth={520}>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Task</Table.Th>
              <Table.Th style={{ minWidth: 120 }}>Result</Table.Th>
              <Table.Th>Details</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {results.map((r) => (
              <Table.Tr key={r.taskId}>
                <Table.Td style={{ whiteSpace: 'nowrap' }}>{r.ref ?? 'Unknown task'}</Table.Td>
                <Table.Td style={{ whiteSpace: 'nowrap' }}>
                  <Badge color={COLORS[r.outcome]} variant="light" style={{ overflow: 'visible', maxWidth: 'none' }}>
                    {r.outcome}
                  </Badge>
                </Table.Td>
                <Table.Td>{r.message ?? ''}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Group justify="flex-end" mt="md">
        <Button onClick={onClose}>Close</Button>
      </Group>
    </Modal>
  );
}
