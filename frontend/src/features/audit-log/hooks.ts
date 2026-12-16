import { useQuery } from '@tanstack/react-query';
import { fetchAudit } from './api';
import type { AuditFilters } from './types';
export function useAuditQuery(filters:AuditFilters,enabled:boolean) {
  return useQuery({ queryKey: ['audit',filters], queryFn: ({ signal }) => fetchAudit(filters,signal),enabled });
}
