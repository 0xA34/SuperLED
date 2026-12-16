import { z } from 'zod';
export const incidentConfigSchema = z.object({ unitId: z.string(), recipients: z.array(z.string().email()).max(20), disconnectedMinutes: z.number().int().min(0).max(10080), missingMinutes: z.number().int().min(0).max(10080) });
export type IncidentConfig = z.infer<typeof incidentConfigSchema>;
export const outboxEntrySchema = z.object({ id: z.string(), unitId: z.string(), deviceId: z.string(), incidentId: z.string(), kind: z.enum(['INCIDENT','RECOVERY']), recipients: z.array(z.string()), subject: z.string(), body: z.string(), at: z.string() });
export type OutboxEntry = z.infer<typeof outboxEntrySchema>;
