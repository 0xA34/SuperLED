import { api } from '@/shared/lib/api';
import {
  mediaDeleteResponseSchema,
  mediaDetailSchema,
  mediaListSchema,
  mediaMutationSchema,
  mediaUploadResponseSchema,
  type MediaDto,
  type MediaJobDto,
  type MediaUsagePlaceDto,
} from './types';

export interface MediaListResult {
  media: MediaDto[];
  jobs: MediaJobDto[];
}

/** FE-03 · BE-07 — danh sách media trong phạm vi đọc + tiến trình chuyển mã đang chạy. */
export async function fetchMedia(signal?: AbortSignal): Promise<MediaListResult> {
  const parsed = mediaListSchema.parse(await api.get<unknown>('/media', { signal }));
  return { media: parsed.media, jobs: parsed.jobs ?? [] };
}

export async function fetchMediaDetail(mediaId: string): Promise<{ media: MediaDto; usage: MediaUsagePlaceDto[] }> {
  return mediaDetailSchema.parse(await api.get<unknown>(`/media/${encodeURIComponent(mediaId)}`));
}

export interface UploadMeta {
  unitId: string;
  folder: string;
  tags: string[];
}

/** BE-07 · BE-08 — tải lên nhiều tệp một lần (multipart); từng tệp thành một bản ghi độc lập. */
export async function uploadMedia(files: File[], meta: UploadMeta): Promise<string[]> {
  const fd = new FormData();
  fd.set('unitId', meta.unitId);
  if (meta.folder.trim()) fd.set('folder', meta.folder.trim());
  fd.set('tags', JSON.stringify(meta.tags));
  for (const f of files) fd.append('files', f, f.name);
  const res = mediaUploadResponseSchema.parse(await api.post<unknown>('/media/upload', undefined, { formData: fd }));
  return res.created;
}

/** VH-04 — đặt/xóa hạn sử dụng (ISO UTC theo giờ tường đơn vị sở hữu). */
export async function updateMediaExpiry(mediaId: string, startAt: string | null, endAt: string | null): Promise<MediaDto> {
  return mediaMutationSchema.parse(await api.patch<unknown>(`/media/${encodeURIComponent(mediaId)}/expiry`, { startAt, endAt })).media;
}

export async function deleteMedia(mediaId: string): Promise<{ deleted: boolean; physicalDeleteDelayed: boolean }> {
  return mediaDeleteResponseSchema.parse(await api.delete<unknown>(`/media/${encodeURIComponent(mediaId)}`));
}
