import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { announcementSchema } from './types';
export async function fetchAnnouncements(signal?:AbortSignal){return z.object({announcements:z.array(announcementSchema)}).parse(await api.get<unknown>('/announcements',{signal})).announcements;}
export async function createAnnouncement(data:{unitId:string;title:string;mediaId:string;endAt:string;deviceIds:string[]}){return api.post('/announcements',data);}
export async function cancelAnnouncement(id:string){return api.post(`/announcements/${encodeURIComponent(id)}/cancel`,{});}
