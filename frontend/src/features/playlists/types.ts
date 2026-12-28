import { z } from 'zod';

/** BE-09 · NT-06 — Playlist và mục playlist (nguồn kiểu duy nhất cho feature playlists). */
export const playlistItemSchema = z.object({
  id: z.string(),
  mediaId: z.string(),
  position: z.number(),
  imageDurationSec: z.number().nullable(),
});
export type PlaylistItemDto = z.infer<typeof playlistItemSchema>;

export const playlistSchema = z.object({
  revision: z.number().int().nonnegative().optional(),
  id: z.string(),
  unitId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  items: z.array(playlistItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PlaylistDto = z.infer<typeof playlistSchema>;

export const playlistMetaSchema = z.object({
  id: z.string(),
  releaseCount: z.number(),
  usedBySchedules: z.array(z.object({ id: z.string(), title: z.string() })),
});
export type PlaylistMetaDto = z.infer<typeof playlistMetaSchema>;

export const playlistsResponseSchema = z.object({
  playlists: z.array(playlistSchema),
  meta: z.array(playlistMetaSchema),
});
export const playlistDetailSchema = z.object({
  playlist: playlistSchema,
  meta: playlistMetaSchema.omit({ id: true }),
});
export const playlistMutationSchema = z.object({ playlist: playlistSchema });
export const playlistDeleteSchema = z.object({ deleted: z.boolean() });

/** Lỗi chi tiết theo từng mục khi server từ chối (index = vị trí mục). */
export const playlistItemErrorSchema = z.object({
  index: z.number(),
  mediaId: z.string().optional(),
});
export type PlaylistItemErrorDto = z.infer<typeof playlistItemErrorSchema>;

export interface PlaylistItemInput {
  mediaId: string;
  imageDurationSec: number | null;
}

export interface PlaylistInput {
  revision?: number;
  unitId?: string;
  name: string;
  description?: string | null;
  items: PlaylistItemInput[];
}
