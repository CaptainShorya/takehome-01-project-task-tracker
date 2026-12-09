import { useQuery } from '@tanstack/react-query';
import { api } from './client.js';
import { useApiMutation } from './projects.js';

export function useProjectTasks(projectId, page, pageSize = 25) {
  return useQuery({
    queryKey: ['tasks', 'list', projectId, page, pageSize],
    queryFn: () => api(`/tasks?projectId=${projectId}&page=${page}&pageSize=${pageSize}`),
  });
}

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
