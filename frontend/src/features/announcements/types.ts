import { z } from 'zod';
export const announcementStateSchema=z.enum(['WAITING','RECEIVED','PLAYING','ENDED','EXPIRED']);
export const announcementDeliverySchema=z.object({deviceId:z.string(),state:announcementStateSchema,receivedAt:z.string().nullable(),cancelPending:z.boolean(),fileReadyAt:z.string().nullable()});
export const announcementSchema=z.object({id:z.string(),unitId:z.string(),authorId:z.string(),authorName:z.string(),title:z.string(),mediaId:z.string(),createdAt:z.string(),endAt:z.string(),cancelledAt:z.string().nullable(),deliveries:z.array(announcementDeliverySchema)});
export type Announcement=z.infer<typeof announcementSchema>;
export type AnnouncementDelivery=z.infer<typeof announcementDeliverySchema>;
