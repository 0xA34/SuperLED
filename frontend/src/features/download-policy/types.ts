import { z } from 'zod';
export const downloadPolicySchema=z.object({unitId:z.string(),startMin:z.number().int().min(0).max(1439),endMin:z.number().int().min(0).max(1439),days:z.array(z.number().int().min(1).max(7)).min(1),bytesPerSecond:z.number().positive().max(1e10),scope:z.enum(['PER_DEVICE','SITE'])}).refine((p)=>p.startMin!==p.endMin,{path:['endMin'],message:'Giờ bắt đầu và kết thúc phải khác nhau.'});
export type DownloadPolicy=z.infer<typeof downloadPolicySchema>;
