import { z } from 'zod';
/** BE-10: cấu trúc công khai của sự kiện nhật ký; không có trường thông tin xác thực. */
export const auditEntrySchema = z.object({
  id: z.string(), at: z.string(), actorType: z.enum(['USER', 'DEVICE', 'SYSTEM']), actorId: z.string(), actorName: z.string(),
  unitId: z.string(), action: z.string(), targetType: z.string(), targetId: z.string(), targetName: z.string(),
  result: z.enum(['SUCCESS', 'FAILURE', 'DENIED']), detail: z.string().optional(),
});
export const auditResponseSchema = z.object({ entries: z.array(auditEntrySchema), total:z.number().int().nonnegative(), page:z.number().int().positive(), pageSize:z.number().int().positive(), actions:z.array(z.string()) });
export type AuditEntryDto = z.infer<typeof auditEntrySchema>;

export type AuditFilters = { page:number; sort:string; scope:string[]; unit:string; action:string; result:string; search:string; from:string; to:string };
