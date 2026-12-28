import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPlaylist,
  deletePlaylist,
  fetchPlaylist,
  fetchPlaylists,
  updatePlaylist,
} from './api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import type { PlaylistInput } from './types';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';
import { ApiError } from '@/shared/lib/api';

export function usePlaylistsQuery() {
  return useQuery({
    queryKey: ['playlists'],
    queryFn: ({ signal }) => fetchPlaylists(signal),
    staleTime: 10_000,
    placeholderData: (prev) => prev,
  });
}

export function usePlaylistQuery(playlistId: string | null) {
  return useQuery({
    queryKey: ['playlists', 'detail', playlistId],
    queryFn: ({ signal }) => fetchPlaylist(playlistId as string, signal),
    enabled: Boolean(playlistId),
    staleTime: 5_000,
  });
}

export function useCreatePlaylistMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaylistInput) => createPlaylist(input),
    onSuccess: () => {
      toast.ok(t('playlists.create.success'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['playlists'] });
    },
    onError: (err: Error) => { toast.error(t('playlists.create.failedTitle'), err.message); if (err instanceof ApiError && err.status === 409) invalidateBackendPlans(qc); },
  });
}

export function useUpdatePlaylistMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ playlistId, input }: { playlistId: string; input: PlaylistInput }) => updatePlaylist(playlistId, input),
    onSuccess: (pl) => {
      toast.ok(t('playlists.editor.saved'));
      invalidateBackendPlans(qc);
      qc.setQueryData(['playlists', 'detail', pl.id], (prev: unknown) => {
        if (prev && typeof prev === 'object') return { ...(prev as Record<string, unknown>), playlist: pl };
        return prev;
      });
      void qc.invalidateQueries({ queryKey: ['playlists'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => { toast.error(t('playlists.editor.saveFailed'), err.message); if (err instanceof ApiError && err.status === 409) invalidateBackendPlans(qc); },
  });
}

export function useDeletePlaylistMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (playlistId: string) => deletePlaylist(playlistId),
    onSuccess: () => {
      toast.ok(t('playlists.delete.success'));
      invalidateBackendPlans(qc);
      void qc.invalidateQueries({ queryKey: ['playlists'] });
      void qc.invalidateQueries({ queryKey: ['releases'] });
    },
    onError: (err: Error) => toast.error(t('playlists.delete.failedTitle'), err.message),
  });
}
