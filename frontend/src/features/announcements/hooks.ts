import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import { cancelAnnouncement,createAnnouncement,fetchAnnouncements } from './api';
export function useAnnouncements(){return useQuery({queryKey:['announcements'],queryFn:({signal})=>fetchAnnouncements(signal),refetchInterval:3000});}
export function useAnnouncementActions(){const qc=useQueryClient();const done=()=>{toast.ok(t('announcementsPage.saved'));};const settled=()=>{void qc.invalidateQueries({queryKey:['announcements']});void qc.invalidateQueries({queryKey:['audit']});};const fail=(e:Error)=>toast.error(t('announcementsPage.failed'),e.message);return {create:useMutation({mutationFn:createAnnouncement,onSuccess:done,onError:fail,onSettled:settled}),cancel:useMutation({mutationFn:cancelAnnouncement,onSuccess:done,onError:fail,onSettled:settled})};}
