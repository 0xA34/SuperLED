import { api } from '@/shared/lib/api';
import {
  playlistDeleteSchema,
  playlistDetailSchema,
  playlistMutationSchema,
  playlistsResponseSchema,
  type PlaylistDto,
  type PlaylistInput,
  type PlaylistMetaDto,
} from './types';

export interface PlaylistsResult {
  playlists: PlaylistDto[];
  meta: PlaylistMetaDto[];
}

/** Danh sách playlist trong phạm vi đọc + thông tin "đang được N bản phát hành dùng" / lịch dùng. */
export async function fetchPlaylists(signal?: AbortSignal): Promise<PlaylistsResult> {
  const parsed = playlistsResponseSchema.parse(await api.get<unknown>('/playlists', { signal }));
  return { playlists: parsed.playlists, meta: parsed.meta };
}

export async function fetchPlaylist(playlistId: string, signal?: AbortSignal): Promise<{ playlist: PlaylistDto; meta: Omit<PlaylistMetaDto, 'id'> }> {
  return playlistDetailSchema.parse(await api.get<unknown>(`/playlists/${encodeURIComponent(playlistId)}`, { signal }));
}

export async function createPlaylist(input: PlaylistInput): Promise<PlaylistDto> {
  return playlistMutationSchema.parse(await api.post<unknown>('/playlists', input)).playlist;
}

export async function updatePlaylist(playlistId: string, input: PlaylistInput): Promise<PlaylistDto> {
  return playlistMutationSchema.parse(await api.patch<unknown>(`/playlists/${encodeURIComponent(playlistId)}`, input)).playlist;
}

export async function deletePlaylist(playlistId: string): Promise<{ deleted: boolean }> {
  return playlistDeleteSchema.parse(await api.delete<unknown>(`/playlists/${encodeURIComponent(playlistId)}`));
}
