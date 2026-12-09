import { Badge, Button, Checkbox, Group, MultiSelect, Select, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS } from '@tt/shared';
import { useEffect, useState } from 'react';
import { usePeople, useProjects } from '../api/projects.js';

const SORTS = [
  { value: 'updatedAt', label: 'Last updated' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
];
/** Date filters that only the dashboard links set (there are no inputs for them), so they are shown as a note. */
export const DATE_FILTERS = ['dueFrom', 'dueTo', 'completedFrom', 'completedTo'];

function dateFilterNote(params) {
  const range = (from, to) => (from && to ? `${from} to ${to}` : from ? `from ${from}` : `up to ${to}`);
  const notes = [];
  if (params.get('dueFrom') || params.get('dueTo')) notes.push(`Due ${range(params.get('dueFrom'), params.get('dueTo'))}`);
  if (params.get('completedFrom') || params.get('completedTo')) notes.push(`Completed ${range(params.get('completedFrom'), params.get('completedTo'))}`);
  return notes.join(' · ');
}

const DEFAULT_ORDER = { dueDate: 'asc', priority: 'desc', updatedAt: 'desc' };
const list = (value) => (value ? value.split(',') : []);

/**
 * The search box, filters and sort. It holds no state of its own except the text being typed:
 * everything lives in the URL (`params`), so a filtered view can be bookmarked or shared.
 * `onChange({ key: value })` sets or clears (empty value) those URL parameters.
 */
export default function FilterBar({ params, onChange, showAssignee, exportHref }) {
  const projects = useProjects(false);
  const people = usePeople();

  // Typing is applied to the URL after a short pause, so each keystroke is not a request.
  const [text, setText] = useState(params.get('q') ?? '');
  const [debounced] = useDebouncedValue(text, 300);
  useEffect(() => {
    if (debounced !== (params.get('q') ?? '')) onChange({ q: debounced });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  const urlQ = params.get('q') ?? '';
  useEffect(() => setText(urlQ), [urlQ]);

  const sort = params.get('sort') ?? 'updatedAt';
  const order = params.get('order') ?? DEFAULT_ORDER[sort];
  const hasFilters = ['q', 'projectId', 'status', 'priority', 'assignee', 'overdue', 'includeArchived', ...DATE_FILTERS].some((k) => params.get(k) && !(k === 'assignee' && !showAssignee));

  return (
    <Group align="flex-end" gap="sm">
      <TextInput label="Search" placeholder="Title or description" value={text} onChange={(e) => setText(e.currentTarget.value)} w={220} />
      <MultiSelect
        label="Project"
        placeholder={list(params.get('projectId')).length > 0 ? undefined : 'All'}
        data={(projects.data ?? []).map((p) => ({ value: p.id, label: `${p.key} · ${p.name}` }))}
        value={list(params.get('projectId'))}
        onChange={(v) => onChange({ projectId: v.join(',') })}
        clearable
        w={220}
      />
      <MultiSelect
        label="Status"
        placeholder={list(params.get('status')).length > 0 ? undefined : 'Any'}
        data={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
        value={list(params.get('status'))}
        onChange={(v) => onChange({ status: v.join(',') })}
        clearable
        w={200}
      />
      <MultiSelect
        label="Priority"
        placeholder={list(params.get('priority')).length > 0 ? undefined : 'Any'}
        data={PRIORITIES.map((s) => ({ value: s, label: PRIORITY_LABELS[s] }))}
        value={list(params.get('priority'))}
        onChange={(v) => onChange({ priority: v.join(',') })}
        clearable
        w={180}
      />
      {showAssignee && (
        <Select
          label="Assignee"
          data={[
            { value: 'me', label: 'Me' },
            { value: 'none', label: 'Unassigned' },
            ...(people.data ?? []).map((u) => ({ value: u.id, label: u.name })),
          ]}
          searchable
          placeholder="Anyone"
          value={params.get('assignee')}
          onChange={(v) => onChange({ assignee: v ?? '' })}
          clearable
          w={180}
        />
      )}
      <Select label="Sort by" data={SORTS} value={sort} allowDeselect={false} onChange={(v) => onChange({ sort: v === 'updatedAt' ? '' : v, order: '' })} w={150} />
      <Select
        label="Order"
        data={[
          { value: 'asc', label: 'Ascending' },
          { value: 'desc', label: 'Descending' },
        ]}
        value={order}
        allowDeselect={false}
        onChange={(v) => onChange({ order: v === DEFAULT_ORDER[sort] ? '' : v })}
        w={140}
      />
      <Checkbox label="Overdue only" checked={params.get('overdue') === 'true'} onChange={(e) => onChange({ overdue: e.currentTarget.checked ? 'true' : '' })} mb={8} />
      <Checkbox label="Include archived projects" checked={params.get('includeArchived') === 'true'} onChange={(e) => onChange({ includeArchived: e.currentTarget.checked ? 'true' : '' })} mb={8} />
      {dateFilterNote(params) && (
        <Badge variant="light" size="lg" mb={8} aria-label={`Date filter: ${dateFilterNote(params)}`}>
          {dateFilterNote(params)}
        </Badge>
      )}
      {hasFilters && (
        <Button variant="subtle" onClick={() => onChange({ q: '', projectId: '', status: '', priority: '', assignee: '', overdue: '', includeArchived: '', ...Object.fromEntries(DATE_FILTERS.map((k) => [k, ''])) })}>
          Clear filters
        </Button>
      )}
      <Button component="a" href={exportHref} variant="default" download>
        Export CSV
      </Button>
    </Group>
  );
}
