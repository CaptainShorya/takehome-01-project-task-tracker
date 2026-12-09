import { Alert, Button, Group, Modal, Text } from '@mantine/core';

/** Field-level messages from a failed request: { key: "Already in use" }. */
export function fieldErrors(error) {
  const result = {};
  if (Array.isArray(error?.details)) for (const d of error.details) if (d.path) result[d.path] = d.message;
  return result;
}

/** Shows the error message of a failed request (the server's message is written for users). */
export function ErrorAlert({ error }) {
  if (!error) return null;
  return (
    <Alert color="red" role="alert">
      {error.message}
    </Alert>
  );
}

/** "Are you sure?" dialog for actions that are hard to undo. */
export function ConfirmModal({ opened, onClose, title, children, confirmLabel, onConfirm, loading, error }) {
  return (
    <Modal opened={opened} onClose={onClose} title={title}>
      <Text size="sm" mb="md">
        {children}
      </Text>
      <ErrorAlert error={error} />
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button color="red" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  );
}
