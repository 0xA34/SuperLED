import { api } from '@/shared/lib/api';
import { auditResponseSchema } from './types';
export async function fetchAudit(signal?: AbortSignal) {
  return auditResponseSchema.parse(await api.get<unknown>('/audit', { signal })).entries;
}
