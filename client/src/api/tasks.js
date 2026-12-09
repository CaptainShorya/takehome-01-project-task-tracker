import { useQuery } from '@tanstack/react-query';
import { api } from './client.js';
import { useApiMutation } from './projects.js';

export function useProjectTasks(projectId, page) {
  return useQuery({
    queryKey: ['tasks', 'list', projectId, page],
    queryFn: () => api(`/tasks?projectId=${projectId}&page=${page}&pageSize=25`),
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
