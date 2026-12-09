import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api('/dashboard') });

export const useAlerts = () => useQuery({ queryKey: ['alerts', 'list'], queryFn: () => api('/alerts') });

/** The number on the navigation badge. Refreshes by itself every 60 seconds. */
export const useAlertCount = () =>
  useQuery({ queryKey: ['alerts', 'count'], queryFn: () => api('/alerts/count').then((r) => r.count), refetchInterval: 60_000 });

export function useDismissAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId) => api(`/alerts/${taskId}/dismiss`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
}
