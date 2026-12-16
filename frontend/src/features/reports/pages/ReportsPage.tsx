import { useEffect, useState } from 'react';
import { ServerPagination } from '@/shared/ui/ServerPagination';
import { toast } from '@/shared/ui/toast-store';
import { fetchPlays } from '../api';
import { Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis } from 'recharts';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { Page,PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input,Select } from '@/shared/ui/Field';
import { DataTable,type SortState,type Column } from '@/shared/ui/DataTable';
import { EmptyState } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { IconCircleCheck,IconTriangleAlert,IconCirclePause,IconX } from '@/shared/ui/icons/status';
import { t } from '@/shared/i18n';
import { formatDateTimeShort,fromDatetimeLocalInTz } from '@/shared/lib/datetime';
import { toCsv } from '../logic/plays';
import { usePlays } from '../hooks';
import type { PlayRecord } from '../types';
const names={COMPLETED:'completed',INTERRUPTED:'interrupted',ERROR:'error',UNKNOWN:'unknown'} as const;
function Result({value}:{value:PlayRecord['result']}){const icon=value==='COMPLETED'?<IconCircleCheck/>:value==='INTERRUPTED'?<IconTriangleAlert/>:value==='ERROR'?<IconX/>:<IconCirclePause/>;return <StatusBadge tone={value==='COMPLETED'?'ok':value==='ERROR'?'danger':value==='INTERRUPTED'?'warn':'idle'} icon={icon}>{t(`reportsPage.${names[value]}`)}</StatusBadge>;}
export default function ReportsPage(){
 const user=useSessionStore((s)=>s.user);const scope=useScope(user);const [unit,setUnit]=useState('');const [device,setDevice]=useState('');const [media,setMedia]=useState('');const [campaign,setCampaign]=useState('');const [from,setFrom]=useState('');const [to,setTo]=useState('');
 const [page,setPage]=useState(1);const [sort,setSort]=useState<SortState>(null);const [exporting,setExporting]=useState(false);
  const scopeKey = [...scope.visibleUnitIds].sort().join(',');
  useEffect(()=>{setPage(1);},[scopeKey]);
 const filters={page,sort:sort?.dir??'',scope:[...scope.visibleUnitIds].sort(),unit,device,media,campaign,from:fromDatetimeLocalInTz(from,scope.timezone)??'',to:fromDatetimeLocalInTz(to,scope.timezone)??''};
 const q=usePlays(filters,!scope.isLoading&&scope.visibleUnitIds.size>0);const rows=q.data?.plays??[];
 const fmt=(x:string)=>formatDateTimeShort(x,scope.timezone);
 const cols:Column<PlayRecord>[]=[{key:'id',header:t('reportsPage.playId'),cell:(p)=>p.playId},{key:'device',header:t('reportsPage.deviceId'),cell:(p)=>p.deviceId},{key:'media',header:t('reportsPage.mediaId'),cell:(p)=>p.mediaId},{key:'campaign',header:t('reportsPage.campaign'),cell:(p)=>p.campaign??'—'},{key:'version',header:t('reportsPage.version'),cell:(p)=>p.scheduleVersion??'—'},{key:'start',header:t('reportsPage.started'),cell:(p)=>fmt(p.startedAt),sortValue:(p)=>p.startedAt},{key:'duration',header:t('reportsPage.duration'),cell:(p)=>p.durationSec},{key:'result',header:t('reportsPage.result'),cell:(p)=><Result value={p.result}/>},{key:'received',header:t('reportsPage.received'),cell:(p)=>fmt(p.receivedAt)}];
 const chart=(Object.keys(names) as PlayRecord['result'][]).map((v)=>({name:t(`reportsPage.${names[v]}`),count:q.data?.counts[v]??0}));
 const exportCsv=async()=>{setExporting(true);try{const all:PlayRecord[]=[];let n=1;let total=0;do{const result=await fetchPlays({...filters,page:n});all.push(...result.plays);total=result.total;if(!result.plays.length)break;n++;}while(all.length<total);
 const text=toCsv([[t('reportsPage.playId'),t('reportsPage.deviceId'),t('reportsPage.mediaId'),t('reportsPage.campaign'),t('reportsPage.version'),t('reportsPage.started'),t('reportsPage.duration'),t('reportsPage.result'),t('reportsPage.received')],...all.map((p)=>[p.playId,p.deviceId,p.mediaId,p.campaign,p.scheduleVersion,p.startedAt,p.durationSec,t(`reportsPage.${names[p.result]}`),p.receivedAt])]);const blob=new Blob([text],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='luot-phat.csv';a.click();URL.revokeObjectURL(url);}catch{toast.error(t('reportsPage.exportError'));}finally{setExporting(false);}};
 return <Page><PageHeader title={t('reportsPage.title')} description={t('reportsPage.description')} srs="VH-03 · NT-09" actions={<Button disabled={!q.data} loading={exporting} onClick={()=>void exportCsv()}>{t('reportsPage.export')}</Button>}/><p>{t('reportsPage.source')} · {t('reportsPage.totalCompleted',{count:q.data?.counts.COMPLETED??0})}</p>
 <div className="grid gap-2 md:grid-cols-3"><Select aria-label={t('reportsPage.unit')} value={unit} onChange={(e)=>{setPage(1);setUnit(e.target.value);}}><option value="">{t('reportsPage.all')}</option>{scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)&&u.features.reports).map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select>{([{key:'device',value:device,set:setDevice},{key:'media',value:media,set:setMedia},{key:'campaign',value:campaign,set:setCampaign}] as const).map((x)=><Input key={x.key} aria-label={t(`reportsPage.${x.key}`)} placeholder={t(`reportsPage.${x.key}`)} value={x.value} onChange={(e)=>{setPage(1);x.set(e.target.value);}}/>)}<label>{t('reportsPage.from')}<Input type="datetime-local" value={from} onChange={(e)=>{setPage(1);setFrom(e.target.value);}}/></label><label>{t('reportsPage.to')}<Input type="datetime-local" value={to} onChange={(e)=>{setPage(1);setTo(e.target.value);}}/></label></div>
 <section className="h-64" aria-label={t('reportsPage.chart')}><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="var(--accent)"/></BarChart></ResponsiveContainer></section>
 <ul className="sr-only">{chart.map((item)=><li key={item.name}>{item.name}: {item.count}</li>)}</ul>
 <DataTable columns={cols} rows={rows} serverSort={sort} onServerSortChange={(value)=>{setPage(1);setSort(value);}} rowKey={(p)=>`${p.deviceId}:${p.playId}`} loading={q.isLoading} error={q.error} onRetry={()=>void q.refetch()} empty={<EmptyState title={t('reportsPage.empty')}/>}/>
 {q.data&&<ServerPagination page={page} total={q.data.total} pageSize={q.data.pageSize} onPageChange={setPage}/>}
 <section><h2 className="font-semibold">{t('reportsPage.sync')}</h2>{q.data?.sync.map(({deviceId,receivedAt})=><p key={deviceId}>{deviceId} · {fmt(receivedAt)}</p>)}</section></Page>;
}
