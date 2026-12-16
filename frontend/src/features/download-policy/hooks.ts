import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import { fetchPolicy,savePolicy } from './api';
export function useDownloadPolicy(unitId:string|null){return useQuery({queryKey:['download-policy',unitId],queryFn:({signal})=>fetchPolicy(unitId!,signal),enabled:!!unitId});}
export function useSaveDownloadPolicy(){const qc=useQueryClient();return useMutation({mutationFn:savePolicy,onSuccess:()=>{toast.ok(t('downloadPolicyPage.saved'));void qc.invalidateQueries({queryKey:['download-policy']});void qc.invalidateQueries({queryKey:['releases']});},onError:(e:Error)=>toast.error(t('downloadPolicyPage.failed'),e.message)});}
