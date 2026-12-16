import { useState } from 'react';
import { Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis } from 'recharts';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { Page,PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input,Select } from '@/shared/ui/Field';
import { DataTable,type Column } from '@/shared/ui/DataTable';
import { EmptyState } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconCircleCheck,IconTriangleAlert,IconCirclePause,IconX } from '@/shared/ui/icons/status';
import { t } from '@/shared/i18n';
import { formatDateTimeShort } from '@/shared/lib/datetime';
import { toCsv } from '../logic/plays';
import { usePlays } from '../hooks';
import type { PlayRecord } from '../types';
const names={COMPLETED:'completed',INTERRUPTED:'interrupted',ERROR:'error',UNKNOWN:'unknown'} as const;
function Result({value}:{value:PlayRecord['result']}){const icon=value==='COMPLETED'?<IconCircleCheck/>:value==='INTERRUPTED'?<IconTriangleAlert/>:value==='ERROR'?<IconX/>:<IconCirclePause/>;return <StatusBadge tone={value==='COMPLETED'?'ok':value==='ERROR'?'danger':value==='INTERRUPTED'?'warn':'idle'} icon={icon}>{t(`reportsPage.${names[value]}`)}</StatusBadge>;}
export default function ReportsPage(){
 const user=useSessionStore((s)=>s.user);const scope=useScope(user);const q=usePlays();const [unit,setUnit]=useState('');const [device,setDevice]=useState('');const [media,setMedia]=useState('');const [campaign,setCampaign]=useState('');const [from,setFrom]=useState('');const [to,setTo]=useState('');
 const rows=(q.data??[]).filter((p)=>scope.visibleUnitIds.has(p.unitId)&&(!unit||p.unitId===unit)&&(!device||p.deviceId.toLowerCase().includes(device.toLowerCase()))&&(!media||p.mediaId.toLowerCase().includes(media.toLowerCase()))&&(!campaign||(p.campaign??'').toLowerCase().includes(campaign.toLowerCase()))&&(!from||Date.parse(p.startedAt)>=new Date(from).getTime())&&(!to||Date.parse(p.startedAt)<=new Date(to).getTime()));
 const fmt=(x:string)=>formatDateTimeShort(x,scope.timezone);
 const cols:Column<PlayRecord>[]=[{key:'id',header:t('reportsPage.playId'),cell:(p)=>p.playId},{key:'device',header:t('reportsPage.deviceId'),cell:(p)=>p.deviceId},{key:'media',header:t('reportsPage.mediaId'),cell:(p)=>p.mediaId},{key:'campaign',header:t('reportsPage.campaign'),cell:(p)=>p.campaign??'—'},{key:'version',header:t('reportsPage.version'),cell:(p)=>p.scheduleVersion??'—'},{key:'start',header:t('reportsPage.started'),cell:(p)=>fmt(p.startedAt),sortValue:(p)=>p.startedAt},{key:'duration',header:t('reportsPage.duration'),cell:(p)=>p.durationSec},{key:'result',header:t('reportsPage.result'),cell:(p)=><Result value={p.result}/>},{key:'received',header:t('reportsPage.received'),cell:(p)=>fmt(p.receivedAt)}];
 const chart=(Object.keys(names) as PlayRecord['result'][]).map((v)=>({name:t(`reportsPage.${names[v]}`),count:rows.filter((p)=>p.result===v).length}));
 const exportCsv=()=>{const text=toCsv([[t('reportsPage.playId'),t('reportsPage.deviceId'),t('reportsPage.mediaId'),t('reportsPage.campaign'),t('reportsPage.version'),t('reportsPage.started'),t('reportsPage.duration'),t('reportsPage.result'),t('reportsPage.received')],...rows.map((p)=>[p.playId,p.deviceId,p.mediaId,p.campaign,p.scheduleVersion,p.startedAt,p.durationSec,t(`reportsPage.${names[p.result]}`),p.receivedAt])]);const blob=new Blob([text],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='luot-phat.csv';a.click();URL.revokeObjectURL(url);};
 return <Page><PageHeader title={t('reportsPage.title')} description={t('reportsPage.description')} srs="VH-03 · NT-09" actions={<Button onClick={exportCsv}>{t('reportsPage.export')}</Button>}/><p>{t('reportsPage.source')} · {t('reportsPage.totalCompleted',{count:rows.filter((p)=>p.result==='COMPLETED').length})}</p>
 <div className="grid gap-2 md:grid-cols-3"><Select aria-label={t('reportsPage.unit')} value={unit} onChange={(e)=>setUnit(e.target.value)}><option value="">{t('reportsPage.all')}</option>{scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)&&u.features.reports).map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select>{([{key:'device',value:device,set:setDevice},{key:'media',value:media,set:setMedia},{key:'campaign',value:campaign,set:setCampaign}] as const).map((x)=><Input key={x.key} aria-label={t(`reportsPage.${x.key}`)} placeholder={t(`reportsPage.${x.key}`)} value={x.value} onChange={(e)=>x.set(e.target.value)}/>)}<label>{t('reportsPage.from')}<Input type="datetime-local" value={from} onChange={(e)=>setFrom(e.target.value)}/></label><label>{t('reportsPage.to')}<Input type="datetime-local" value={to} onChange={(e)=>setTo(e.target.value)}/></label></div>
 <section className="h-64" aria-label={t('reportsPage.chart')}><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="var(--accent)"/></BarChart></ResponsiveContainer></section>
 <DataTable columns={cols} rows={rows} rowKey={(p)=>`${p.deviceId}:${p.playId}`} loading={q.isLoading} error={q.error} onRetry={()=>void q.refetch()} paginate empty={<EmptyState title={t('reportsPage.empty')}/>}/>
 <section><h2 className="font-semibold">{t('reportsPage.sync')}</h2>{[...new Set(rows.map((p)=>p.deviceId))].map((id)=>{const last=rows.filter((p)=>p.deviceId===id).map((p)=>p.receivedAt).sort().at(-1);return <p key={id}>{id} · {last?fmt(last):t('reportsPage.noSync')}</p>;})}</section></Page>;
}
