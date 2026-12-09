// Data hooks for projects, members and users. TanStack Query caches responses by key; after any
// change we mark all project/task data stale so every screen refetches what it shows.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export function useProjects(includeArchived) {
  return useQuery({
    queryKey: ['projects', 'list', includeArchived],
    queryFn: () => api(`/projects?includeArchived=${includeArchived}`).then((r) => r.items),
  });
}

/** { project, members } */
export function useProject(projectId) {
  return useQuery({ queryKey: ['projects', 'detail', projectId], queryFn: () => api(`/projects/${projectId}`) });
}

/** People the viewer may pick as an assignee: everyone for managers, project colleagues for members. */
export function usePeople() {
  return useQuery({ queryKey: ['people'], queryFn: () => api('/users/people').then((r) => r.items), staleTime: 60_000 });
}

/** All users, for the owner and member pickers. Managers only, so it is switched off for members. */
export function useUsers(enabled) {
  return useQuery({ queryKey: ['users'], queryFn: () => api('/users').then((r) => r.items), enabled });
}

/** A mutation that, when it succeeds, refreshes everything that could have changed. */
export function useApiMutation(fn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of ['projects', 'tasks', 'task', 'timeline', 'dashboard', 'alerts']) queryClient.invalidateQueries({ queryKey: [key] });
    },
  });
}

export const useCreateProject = () => useApiMutation((body) => api('/projects', { method: 'POST', body }));
export const useUpdateProject = (id) => useApiMutation((body) => api(`/projects/${id}`, { method: 'PATCH', body }));
export const useArchiveProject = (id) => useApiMutation(() => api(`/projects/${id}/archive`, { method: 'POST' }));
export const useRestoreProject = (id) => useApiMutation(() => api(`/projects/${id}/restore`, { method: 'POST' }));
export const useAddMember = (id) => useApiMutation((userId) => api(`/projects/${id}/members`, { method: 'POST', body: { userId } }));
export const useRemoveMember = (id) => useApiMutation((userId) => api(`/projects/${id}/members/${userId}`, { method: 'DELETE' }));
