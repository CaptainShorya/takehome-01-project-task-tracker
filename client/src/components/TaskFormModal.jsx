import { Button, Group, Modal, Select, Stack, TextInput, Textarea } from '@mantine/core';
import { PRIORITIES, PRIORITY_LABELS } from '@tt/shared';
import { useState } from 'react';
import { useCreateTask, useUpdateTask } from '../api/tasks.js';
import { ErrorAlert, fieldErrors } from './forms.jsx';

/** Create (with `projectId`) or edit (with `task`) a task. Status is not editable here by design. */
export default function TaskFormModal({ opened, onClose, projectId, task, onSaved }) {
  const editing = Boolean(task);
  const create = useCreateTask(projectId);
  const update = useUpdateTask(task?.id);
  const mutation = editing ? update : create;

  const [values, setValues] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'medium',
    dueDate: task?.dueDate ?? '',
  });
  const set = (field) => (event) => {
    const value = event.currentTarget.value;
    setValues((v) => ({ ...v, [field]: value }));
  };
  const errors = fieldErrors(mutation.error);

  function submit(event) {
    event.preventDefault();
    mutation.mutate(
      { ...values, dueDate: values.dueDate === '' ? null : values.dueDate },
      {
        onSuccess: (data) => {
          onSaved?.(data.task);
          onClose();
        },
      },
    );
  }

  return (
    <Modal opened={opened} onClose={onClose} title={editing ? `Edit ${task.ref}` : 'New task'}>
      <form onSubmit={submit}>
        <Stack>
          <TextInput label="Title" required value={values.title} onChange={set('title')} error={errors.title} maxLength={200} data-autofocus />
          <Textarea label="Description" value={values.description} onChange={set('description')} error={errors.description} autosize minRows={3} maxLength={10000} />
          <Group grow align="flex-start">
            <Select
              label="Priority"
              allowDeselect={false}
              data={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
              value={values.priority}
              onChange={(priority) => setValues((v) => ({ ...v, priority }))}
              error={errors.priority}
            />
            <TextInput label="Due date" type="date" value={values.dueDate} onChange={set('dueDate')} error={errors.dueDate} />
          </Group>
          {mutation.error && Object.keys(errors).length === 0 && <ErrorAlert error={mutation.error} />}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save' : 'Create task'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
