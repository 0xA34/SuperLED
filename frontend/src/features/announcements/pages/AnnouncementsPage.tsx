import { useState } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { useDevicesQuery } from '@/features/devices/hooks';
import { Page,PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Dialog,ConfirmDialog } from '@/shared/ui/Dialog';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconClock,IconCircleCheck,IconCirclePause,IconHourglass } from '@/shared/ui/icons/status';
import { ErrorState,EmptyState,Skeleton } from '@/shared/ui/States';
import { formatDateTimeShort } from '@/shared/lib/datetime';
import { t } from '@/shared/i18n';
import { useAnnouncements,useAnnouncementActions } from '../hooks';
import { AnnouncementForm } from '../components/AnnouncementForm';
import type { Announcement } from '../types';
export default function AnnouncementsPage(){const user=useSessionStore((s)=>s.user);const scope=useScope(user);const permission=usePermission('announcements.manage');const query=useAnnouncements();const actions=useAnnouncementActions();const devices=useDevicesQuery();const [open,setOpen]=useState(false);const [cancel,setCancel]=useState<Announcement|null>(null);const units=scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)&&u.features.announcements);const records=(query.data??[]).filter((a)=>units.some((u)=>u.id===a.unitId));
 return <Page><PageHeader title={t('announcementsPage.title')} description={t('announcementsPage.description')} srs="VH-05 · NT-11" actions={<Button variant="primary" disabled={!units.length} lockedReason={permission.allowed?null:permission.reason} onClick={()=>setOpen(true)}>{t('announcementsPage.create')}</Button>}/>
 {query.isLoading?<Skeleton className="h-40"/>:query.error?<ErrorState onRetry={()=>void query.refetch()}/>:!records.length?<EmptyState title={t(units.length?'announcementsPage.none':'announcementsPage.noUnit')}/>:records.map((a)=><section key={a.id} className="rounded-md border border-line p-4 space-y-3"><div className="flex justify-between gap-2"><div><h2 className="font-semibold">{a.title}</h2><p className="text-sm text-ink-3">{t('announcementsPage.author')}: {a.authorName} · {t('announcementsPage.expiry')}: {formatDateTimeShort(a.endAt,scope.units.find((u)=>u.id===a.unitId)?.timezone)}</p></div><Button size="sm" variant="danger" disabled={!!a.cancelledAt||Date.parse(a.endAt)<=Date.now()} lockedReason={permission.allowed?null:permission.reason} onClick={()=>setCancel(a)}>{t('announcementsPage.cancel')}</Button></div><h3 className="text-sm font-semibold">{t('announcementsPage.status')}</h3><ul>{a.deliveries.map((d)=><li key={d.deviceId} className="flex justify-between gap-2 border-b border-line py-2"><span>{devices.data?.find((x)=>x.id===d.deviceId)?.name??d.deviceId}</span><StatusBadge tone={d.cancelPending?'warn':d.state==='PLAYING'?'ok':d.state==='EXPIRED'?'idle':'info'} icon={d.cancelPending?<IconHourglass/>:d.state==='PLAYING'?<IconCircleCheck/>:d.state==='EXPIRED'||d.state==='ENDED'?<IconCirclePause/>:<IconClock/>}>{t(d.cancelPending?'announcementsPage.cancelPending':`announcementsPage.${d.state}`)}</StatusBadge></li>)}</ul></section>)}
 <Dialog open={open} onOpenChange={setOpen} title={t('announcementsPage.create')}><AnnouncementForm units={units} close={()=>setOpen(false)}/></Dialog><ConfirmDialog open={!!cancel} onOpenChange={(v)=>{if(!v)setCancel(null);}} title={t('announcementsPage.cancelTitle')} description={t('announcementsPage.cancelDesc')} confirmLabel={t('announcementsPage.cancel')} loading={actions.cancel.isPending} onConfirm={()=>{if(cancel)actions.cancel.mutate(cancel.id,{onSuccess:()=>setCancel(null)});}}/></Page>;
}
