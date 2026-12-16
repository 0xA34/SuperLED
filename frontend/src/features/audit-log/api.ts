import { api } from '@/shared/lib/api';
import { auditResponseSchema, type AuditFilters } from './types';
export async function fetchAudit(filters:AuditFilters,signal?: AbortSignal) {
  const params = new URLSearchParams();
  for(const [key,value] of Object.entries(filters)) {
    if(Array.isArray(value)) value.forEach((item)=>params.append(key,item));
    else if(value !== '') params.set(key,String(value));
  }
  return auditResponseSchema.parse(await api.get<unknown>(`/audit?${params}`, { signal }));
}
