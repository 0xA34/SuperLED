import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { t } from '@/shared/i18n';
import { toast } from '@/shared/ui/toast-store';
import { fetchIncidents,fetchIncidentConfigs,fetchOutbox,saveIncidentConfig } from './api';
export function useIncidents() { return useQuery({queryKey:['incidents','all'],queryFn:({signal})=>fetchIncidents(signal),refetchInterval:5000}); }
export function useIncidentConfigs(enabled:boolean) { return useQuery({queryKey:['incident-config'],queryFn:({signal})=>fetchIncidentConfigs(signal),enabled}); }
export function useIncidentOutbox(enabled:boolean) { return useQuery({queryKey:['incident-outbox'],queryFn:({signal})=>fetchOutbox(signal),enabled,refetchInterval:5000}); }
export function useSaveIncidentConfig() { const qc=useQueryClient(); return useMutation({mutationFn:saveIncidentConfig,onSuccess:()=>{toast.ok(t('incidentPage.saved'));void qc.invalidateQueries({queryKey:['incident-config']});},onError:(e:Error)=>toast.error(t('incidentPage.failed'),e.message)}); }
