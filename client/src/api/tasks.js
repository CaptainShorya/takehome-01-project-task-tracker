import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './client.js';
import { useApiMutation } from './projects.js';

export function useProjectTasks(projectId, page, pageSize = 25) {
  return useQuery({
    queryKey: ['tasks', 'list', projectId, page, pageSize],
    queryFn: () => api(`/tasks?projectId=${projectId}&page=${page}&pageSize=${pageSize}`),
  });
}

/** One page of tasks. `queryString` is the filter/sort/page part of the URL, e.g. "status=done&page=2". */
export function useTaskList(queryString) {
  return useQuery({
    queryKey: ['tasks', 'list', 'filtered', queryString],
    queryFn: () => api(`/tasks?${queryString}`),
    placeholderData: keepPreviousData, // keep showing the old page while the next one loads
  });
}

export const useBulk = () => useApiMutation((body) => api('/tasks/bulk', { method: 'POST', body }));

export function useTask(taskId) {
  return useQuery({ queryKey: ['task', taskId], queryFn: () => api(`/tasks/${taskId}`).then((r) => r.task) });
}

export function useTimeline(taskId) {
  return useQuery({ queryKey: ['timeline', taskId], queryFn: () => api(`/tasks/${taskId}/timeline`).then((r) => r.items) });
}

export const useCreateTask = (projectId) => useApiMutation((body) => api(`/projects/${projectId}/tasks`, { method: 'POST', body }));
export const useUpdateTask = (id) => useApiMutation((body) => api(`/tasks/${id}`, { method: 'PATCH', body }));
export const useDeleteTask = (id) => useApiMutation(() => api(`/tasks/${id}`, { method: 'DELETE' }));
export const useAddComment = (id) => useApiMutation((body) => api(`/tasks/${id}/comments`, { method: 'POST', body: { body } }));
export const useTransitionTask = (id) => useApiMutation((to) => api(`/tasks/${id}/transitions`, { method: 'POST', body: { to } }));
export const useAssign = (id) => useApiMutation((userId) => api(`/tasks/${id}/assignees/${userId}`, { method: 'PUT' }));
export const useUnassign = (id) => useApiMutation((userId) => api(`/tasks/${id}/assignees/${userId}`, { method: 'DELETE' }));
export const useAddBlocker = (id) => useApiMutation((blockerId) => api(`/tasks/${id}/blockers/${blockerId}`, { method: 'PUT' }));
export const useRemoveBlocker = (id) => useApiMutation((blockerId) => api(`/tasks/${id}/blockers/${blockerId}`, { method: 'DELETE' }));
