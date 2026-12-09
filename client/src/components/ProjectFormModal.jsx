import { Button, Group, Modal, Select, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { useState } from 'react';
import { useCreateProject, useUpdateProject, useUsers } from '../api/projects.js';
import { ErrorAlert, fieldErrors } from './forms.jsx';

/** Create (no `project`) or edit (with `project`) a project. Managers only. */
export default function ProjectFormModal({ opened, onClose, project, onSaved }) {
  const editing = Boolean(project);
  const users = useUsers(opened);
  const create = useCreateProject();
  const update = useUpdateProject(project?.id);
  const mutation = editing ? update : create;

  const [values, setValues] = useState({
    key: project?.key ?? '',
    name: project?.name ?? '',
    description: project?.description ?? '',
    ownerId: project?.owner.id ?? null,
  });
  const set = (field) => (event) => {
    const value = event.currentTarget.value; // read first: the event is gone by the time the updater runs
    setValues((v) => ({ ...v, [field]: value }));
  };
  const errors = fieldErrors(mutation.error);

  function submit(event) {
    event.preventDefault();
    mutation.mutate(values, {
      onSuccess: (data) => {
        onSaved?.(data.project);
        onClose();
      },
    });
  }

  return (
    <Modal opened={opened} onClose={onClose} title={editing ? 'Edit project' : 'New project'}>
      <form onSubmit={submit}>
        <Stack>
          <TextInput label="Key" description="2-10 letters or digits, e.g. ACME. Task references look like ACME-12." required value={values.key} onChange={set('key')} error={errors.key} maxLength={10} />
          <TextInput label="Name" required value={values.name} onChange={set('name')} error={errors.name} maxLength={100} />
          <Textarea label="Description" value={values.description} onChange={set('description')} error={errors.description} autosize minRows={2} maxLength={2000} />
          <Select
            label="Owner"
            required
            searchable
            data={(users.data ?? []).map((u) => ({ value: u.id, label: `${u.name} (${u.role})` }))}
            value={values.ownerId}
            onChange={(ownerId) => setValues((v) => ({ ...v, ownerId }))}
            error={errors.ownerId}
            placeholder={users.isLoading ? 'Loading…' : 'Choose an owner'}
          />
          {mutation.error && Object.keys(errors).length === 0 && <ErrorAlert error={mutation.error} />}
          {editing && values.key !== project.key && (
            <Text size="sm" c="dimmed">
              Changing the key renames every task reference (ACME-12 becomes {values.key || 'NEW'}-12).
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save' : 'Create project'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
