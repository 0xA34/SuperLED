import { useState } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { Page, PageHeader } from '@/shared/ui/Page';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Drawer, DetailRow } from '@/shared/ui/Drawer';
import { IncidentStateBadge } from '@/shared/ui/WorkflowBadges';
import { Select } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Banner, EmptyState, ErrorState, Skeleton } from '@/shared/ui/States';
import { formatDateTimeShort } from '@/shared/lib/datetime';
import { t } from '@/shared/i18n';
import type { Incident } from '@/features/dashboard/api';
import { useIncidentConfigs,useIncidentOutbox,useIncidents } from '../hooks';
import { IncidentConfigForm } from '../components/IncidentConfigForm';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { BackendSettings } from '@/features/backend-settings/BackendSettingsPage';
export default function IncidentsPage() {
 const user=useSessionStore((s)=>s.user); const scope=useScope(user); const manage=usePermission('incidents.manage'); const query=useIncidents(); const configs=useIncidentConfigs(manage.allowed && MOCK_ENABLED); const outbox=useIncidentOutbox(manage.allowed && MOCK_ENABLED);
 const [status,setStatus]=useState('OPEN'); const [unit,setUnit]=useState(''); const [selected,setSelected]=useState<Incident|null>(null);
 const rows=(query.data??[]).filter((i)=>scope.visibleUnitIds.has(i.unitId)&&(!unit||i.unitId===unit)&&(status==='ALL'||i.status===status));
 const name=(id:string)=>scope.units.find((u)=>u.id===id)?.name??id; const fmt=(s:string|null)=>s?formatDateTimeShort(s,scope.timezone):'—';
 const columns:Column<Incident>[]=[{key:'device',header:t('incidentPage.device'),cell:(i)=>i.deviceName},{key:'branch',header:t('incidentPage.branch'),cell:(i)=>i.branchName},{key:'cause',header:t('incidentPage.cause'),cell:(i)=>t(i.type==='DISCONNECTED'?'incidentPage.disconnect':'incidentPage.missing')},{key:'start',header:t('incidentPage.started'),cell:(i)=>fmt(i.startedAt)},{key:'last',header:t('incidentPage.lastReport'),cell:(i)=>fmt(i.lastReportAt)},{key:'status',header:t('incidentPage.status'),cell:(i)=><IncidentStateBadge open={i.status==='OPEN'}/>},{key:'view',header:'',cell:(i)=><Button size="xs" onClick={()=>setSelected(i)}>{t('incidentPage.view')}</Button>}];
 const available=(configs.data??[]).filter((c)=>scope.visibleUnitIds.has(c.unitId)&&scope.writableUnitIds.has(c.unitId)); const selectedConfig=available.find((c)=>c.unitId===unit)??available[0];
 return <Page><PageHeader title={t('incidentPage.title')} description={t('incidentPage.description')} srs="VH-01 · NT-07"/><Banner tone="info">{t('incidentPage.emailNote')}</Banner>
 <div className="flex gap-2"><Select aria-label={t('incidentPage.status')} value={status} onChange={(e)=>setStatus(e.target.value)}><option value="ALL">{t('incidentPage.all')}</option><option value="OPEN">{t('incidentPage.open')}</option><option value="RESOLVED">{t('incidentPage.resolved')}</option></Select><Select aria-label={t('incidentPage.unit')} value={unit} onChange={(e)=>setUnit(e.target.value)}><option value="">{t('incidentPage.all')}</option>{scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)).map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></div>
 <DataTable columns={columns} rows={rows} rowKey={(i)=>i.id} loading={query.isLoading} error={query.error} onRetry={()=>void query.refetch()} empty={<EmptyState title={t('incidentPage.empty')}/>} paginate/>
 {manage.allowed && !MOCK_ENABLED && <BackendSettings section="incidents" />}
 {manage.allowed && MOCK_ENABLED && <><section className="rounded-md border border-line p-4 space-y-3"><h2 className="font-semibold">{t('incidentPage.config')}</h2>{configs.isLoading?<Skeleton className="h-24"/>:configs.error?<ErrorState onRetry={()=>void configs.refetch()}/>:selectedConfig?<><Select aria-label={t('incidentPage.unit')} value={selectedConfig.unitId} onChange={(e)=>setUnit(e.target.value)}>{available.map((c)=><option key={c.unitId} value={c.unitId}>{name(c.unitId)}</option>)}</Select><IncidentConfigForm key={`${selectedConfig.unitId}:${JSON.stringify(selectedConfig)}`} config={selectedConfig}/></>:<EmptyState title={t('incidentPage.empty')}/>}</section>
 <section className="rounded-md border border-line p-4 space-y-3"><h2 className="font-semibold">{t('incidentPage.outbox')}</h2>{outbox.isLoading?<Skeleton className="h-24"/>:outbox.error?<ErrorState onRetry={()=>void outbox.refetch()}/>:!outbox.data?.length?<EmptyState title={t('incidentPage.outboxEmpty')}/>:<ul>{outbox.data.filter((m)=>scope.visibleUnitIds.has(m.unitId)&&(!unit||m.unitId===unit)).map((m)=><li className="border-b border-line py-2 text-sm" key={m.id}><strong>{m.subject}</strong> · {fmt(m.at)}<p>{m.body}</p><p>{m.recipients.join(', ')}</p></li>)}</ul>}</section></>}
 <Drawer open={!!selected} onOpenChange={(v)=>{if(!v)setSelected(null);}} title={t('incidentPage.detail')}>{selected&&<dl><DetailRow label={t('incidentPage.device')}>{selected.deviceName}</DetailRow><DetailRow label={t('incidentPage.branch')}>{selected.branchName}</DetailRow><DetailRow label={t('incidentPage.started')}>{fmt(selected.startedAt)}</DetailRow><DetailRow label={t('incidentPage.lastReport')}>{fmt(selected.lastReportAt)}</DetailRow><DetailRow label={t('incidentPage.detail')}>{selected.detail}</DetailRow></dl>}</Drawer></Page>;
}
