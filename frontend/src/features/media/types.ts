import { z } from 'zod';

/** FE-03 · BE-07/08 · VH-04 — media + bản xuất + hạn sử dụng + nơi đang dùng. */
export const mediaOutputSchema = z.object({
  id: z.string(),
  profileName: z.string(),
  width: z.number(),
  height: z.number(),
  sizeBytes: z.number(),
  checksumSha256: z.string(),
  status: z.enum(['PENDING', 'PROCESSING', 'READY', 'FAILED']),
  path: z.string(),
});

export const expiryWindowSchema = z
  .object({
    startAt: z.string().nullable(),
    endAt: z.string().nullable(),
  })
  .nullable();

export const mediaSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  name: z.string(),
  type: z.enum(['VIDEO', 'IMAGE']),
  mimeType: z.string(),
  sizeBytes: z.number(),
  durationSec: z.number(),
  width: z.number(),
  height: z.number(),
  folder: z.string().nullable(),
  tags: z.array(z.string()),
  status: z.enum(['PENDING', 'PROCESSING', 'READY', 'FAILED']),
  failureReason: z.string().nullable().optional(),
  checksumSha256: z.string(),
  uploadedBy: z.string(),
  uploadedAt: z.string(),
  readyAt: z.string().nullable().optional(),
  thumbSeed: z.number(),
  outputs: z.array(mediaOutputSchema),
  expiry: expiryWindowSchema,
});
export type MediaDto = z.infer<typeof mediaSchema>;

export const mediaJobSchema = z.object({
  mediaId: z.string(),
  state: z.enum(['PENDING', 'PROCESSING']),
  progress: z.number(),
});
export type MediaJobDto = z.infer<typeof mediaJobSchema>;

export const mediaListSchema = z.object({ media: z.array(mediaSchema), jobs: z.array(mediaJobSchema).optional() });
export const mediaPageSchema = mediaListSchema.extend({total:z.number().int().nonnegative(),page:z.number().int().positive(),pageSize:z.number().int().positive(),activeJobs:z.boolean(),facets:z.object({folders:z.array(z.string()),tags:z.array(z.string())}),storage:z.object({totalBytes:z.number(),totalCount:z.number(),byUnit:z.array(z.object({unitId:z.string(),unitName:z.string(),usedBytes:z.number(),readyBytes:z.number(),count:z.number(),readyCount:z.number()}))}),unitIds:z.array(z.string())});
export const mediaUploadResponseSchema = z.object({ created: z.array(z.string()) });
export const mediaDeleteResponseSchema = z.object({ deleted: z.boolean(), physicalDeleteDelayed: z.boolean() });
export const mediaMutationSchema = z.object({ media: mediaSchema });

export const mediaUsagePlaceSchema = z.object({
  kind: z.enum(['PLAYLIST', 'RELEASE']),
  id: z.string(),
  name: z.string(),
  effective: z.boolean(),
});
export type MediaUsagePlaceDto = z.infer<typeof mediaUsagePlaceSchema>;
export const mediaDetailSchema = z.object({ media: mediaSchema, usage: z.array(mediaUsagePlaceSchema) });
