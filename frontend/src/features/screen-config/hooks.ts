import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createScreenGroup, fetchScreenGroups, saveScreenGroup } from './api';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import type { ScreenGroupInput } from './types';
export function useScreenGroups() { return useQuery({ queryKey: ['screen-groups'], queryFn: ({ signal }) => fetchScreenGroups(signal) }); }
export function useSaveScreenGroup() {
  const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, input }: { id: string; input: ScreenGroupInput }) => saveScreenGroup(id, input), onSuccess: () => { toast.ok(t('screenConfig.saved')); void qc.invalidateQueries({ queryKey: ['screen-groups'] }); }, onError: (e: Error) => toast.error(t('screenConfig.saveError'), e.message) });
}

export function useCreateScreenGroup() { const qc=useQueryClient(); return useMutation({mutationFn:createScreenGroup,onSuccess:()=>{toast.ok(t('screenConfig.saved'));void qc.invalidateQueries({queryKey:['screen-groups']});},onError:(e:Error)=>toast.error(t('screenConfig.saveError'),e.message)}); }
