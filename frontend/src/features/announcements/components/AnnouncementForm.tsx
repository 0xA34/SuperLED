import { useState } from 'react';
import type { Unit } from '@/shared/types/domain';
import { useDevicesQuery } from '@/features/devices/hooks';
import { useMediaQuery } from '@/features/media/hooks';
import { fromDatetimeLocalInTz } from '@/shared/lib/datetime';
import { Input,Select,Checkbox } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { t } from '@/shared/i18n';
import { useAnnouncementActions } from '../hooks';
import { ApiError } from '@/shared/lib/api';
export function AnnouncementForm({units,close}:{units:Unit[];close:()=>void}){
 const [unitId,setUnitId]=useState(units[0]?.id??'');const [title,setTitle]=useState('');const [mediaId,setMediaId]=useState('');const [end,setEnd]=useState('');const [devices,setDevices]=useState<string[]>([]);const dev=useDevicesQuery();const media=useMediaQuery();const actions=useAnnouncementActions();const unit=units.find((u)=>u.id===unitId);const endAt=fromDatetimeLocalInTz(end,unit?.timezone??'Asia/Ho_Chi_Minh');
 const valid=!!unit&&!!title.trim()&&!!mediaId&&!!endAt&&Date.parse(endAt)>Date.now()&&devices.length>0;
 return <div className="space-y-3"><label>{t('announcementsPage.unit')}<Select value={unitId} onChange={(e)=>{setUnitId(e.target.value);setMediaId('');setDevices([]);}}>{units.map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></label><label>{t('announcementsPage.name')}<Input value={title} onChange={(e)=>setTitle(e.target.value)}/></label><label>{t('announcementsPage.media')}<Select value={mediaId} onChange={(e)=>setMediaId(e.target.value)}><option value="">—</option>{media.data?.media.filter((m)=>m.unitId===unitId&&m.status==='READY'&&(!m.expiry?.startAt||Date.parse(m.expiry.startAt)<=Date.now())&&(!m.expiry?.endAt||Date.parse(m.expiry.endAt)>Date.now())).map((m)=><option key={m.id} value={m.id}>{m.name}</option>)}</Select></label><label>{t('announcementsPage.end')}<Input type="datetime-local" value={end} onChange={(e)=>setEnd(e.target.value)}/></label><fieldset><legend>{t('announcementsPage.devices')}</legend>{dev.data?.filter((d)=>d.unitId===unitId&&!d.isRevoked).map((d)=><Checkbox key={d.id} label={d.name} checked={devices.includes(d.id)} onChange={(v)=>setDevices(v?[...devices,d.id]:devices.filter((x)=>x!==d.id))}/>)}</fieldset><Button variant="primary" disabled={!valid} loading={actions.create.isPending} onClick={()=>{if(endAt)actions.create.mutate({unitId,title,mediaId,endAt,deviceIds:devices},{onSuccess:close,onError:(error)=>{
   if (error instanceof ApiError && error.code === 'NOTICE_PARTIAL_FAILURE') {
     const ids = (error.details as { successfulDeviceIds?: string[] } | undefined)?.successfulDeviceIds ?? [];
     setDevices(current => current.filter(id => !ids.includes(id)));
   }
 } });}}>{t('announcementsPage.send')}</Button></div>;
}
