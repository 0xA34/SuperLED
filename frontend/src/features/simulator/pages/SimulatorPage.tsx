import { useEffect, useState } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { useDevicesQuery, useSimNetworkMutation } from '@/features/devices/hooks';
import { useScreenGroups } from '@/features/screen-config/hooks';
import { resolveContent } from '@/shared/schedule-engine';
import { fromDatetimeLocalInTz, toDatetimeLocalInTz } from '@/shared/lib/datetime';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input, Select } from '@/shared/ui/Field';
import { ScreenPreview } from '@/shared/ui/ScreenPreview';
import { Banner, EmptyState, ErrorState, Skeleton } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { usePairingDemo, useSimulator, useSimulatorPattern } from '../hooks';
import { patternIsActive } from '../logic/pattern';
import type { Pattern } from '../types';
const patterns:Pattern[]=['RED','GREEN','BLUE','GRID','CIRCLE','CORNERS'];
const names:Record<Pattern,string>={RED:'red',GREEN:'green',BLUE:'blue',GRID:'grid',CIRCLE:'circle',CORNERS:'corners'};
export default function SimulatorPage() {
 const user=useSessionStore((s)=>s.user);const scope=useScope(user);const devices=useDevicesQuery();const groups=useScreenGroups();const permission=usePermission('devices.edit');const network=useSimNetworkMutation();
 const {mutate:setPatternCommand}=useSimulatorPattern();const pairingPerm=usePermission('devices.pair');const pairing=usePairingDemo(pairingPerm.allowed);
 const [selected,setSelected]=useState('');const [offset,setOffset]=useState(0);const [now,setNow]=useState(Date.now());const [pattern,setPattern]=useState<Pattern|null>(null);const [deadline,setDeadline]=useState<number|null>(null);
 const visible=(devices.data??[]).filter((d)=>scope.visibleUnitIds.has(d.unitId));const device=visible.find((d)=>d.id===selected)??visible[0];const simulator=useSimulator(device?.id??null);const group=groups.data?.find((g)=>g.deviceIds.includes(device?.id??''));const unit=scope.units.find((u)=>u.id===device?.unitId);const tz=unit?.timezone??'Asia/Ho_Chi_Minh';const at=now+offset;
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{if(deadline===null||now<deadline)return;const timer=setTimeout(()=>{setPattern(null);setDeadline(null);},0);return()=>clearTimeout(timer);},[now,deadline]);
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;if(e.key==='Escape'){setPattern(null);setDeadline(null);if(device)setPatternCommand({deviceId:device.id,active:false});}const i=Number(e.key)-1;if(Number.isInteger(i)&&i>=0&&i<patterns.length){setPattern(patterns[i]??null);setDeadline(Date.now()+(group?.testDurationSec??60)*1000);if(device)setPatternCommand({deviceId:device.id,active:true});}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[group?.testDurationSec,device,setPatternCommand]);
 const context = simulator.data ?? (device && pattern ? { tz, schedules: [], playlists: [], defaultContent: null } : null);
 const result=device&&context?resolveContent({...context,unitId:device.unitId,device:{id:device.id,unitId:device.unitId,name:device.name,revoked:device.isRevoked},testPatterns:pattern && patternIsActive(deadline,now)?[{id:'demo',unitId:device.unitId,deviceIds:[device.id],active:true}]:[]},at):null;
 return <Page><PageHeader title={t('simulatorPage.title')} description={t('simulatorPage.description')} srs="VH-02 · NT-08"/><Banner tone="info">{t('simulatorPage.manual')}</Banner>{import.meta.env.DEV&&pairingPerm.allowed&&<section className="rounded-md border border-line p-4"><h2 className="font-semibold">{t('simulatorPage.pairing')}</h2>{pairing.isLoading?<Skeleton className="h-12"/>:pairing.error?<ErrorState onRetry={()=>void pairing.refetch()}/>:!pairing.data?.length?<p>{t('simulatorPage.pairingEmpty')}</p>:<ul>{pairing.data.map((p)=><li key={p.id}>{p.name} · {p.ip} · {p.sdk} · <strong>{p.code}</strong></li>)}</ul>}</section>}
 {devices.isLoading||groups.isLoading?<Skeleton className="h-40"/>:devices.error||groups.error?<ErrorState onRetry={()=>{void devices.refetch();void groups.refetch();}}/>:!device?<EmptyState title={t('simulatorPage.noDevice')}/>:<>
 <label>{t('simulatorPage.device')}<Select value={device.id} onChange={(e)=>{setSelected(e.target.value);setPattern(null);setDeadline(null);}}>{visible.map((d)=><option key={d.id} value={d.id}>{d.name}</option>)}</Select></label>
 <div className="flex flex-wrap gap-2"><Button lockedReason={permission.allowed?null:permission.reason} loading={network.isPending} onClick={()=>network.mutate({deviceId:device.id,up:!(device.simNetworkUp ?? device.isOnline)})}>{t('simulatorPage.network')}: {t((device.simNetworkUp ?? device.isOnline)?'simulatorPage.online':'simulatorPage.offline')}</Button><Button onClick={()=>{setPattern(null);setDeadline(null);setPatternCommand({deviceId:device.id,active:false,powerLoss:true});}}>{t('simulatorPage.power')}</Button></div>
 <label>{t('simulatorPage.time')}<Input type="datetime-local" value={toDatetimeLocalInTz(at,tz)} onChange={(e)=>{const iso=fromDatetimeLocalInTz(e.target.value,tz);if(iso)setOffset(Date.parse(iso)-Date.now());}}/></label>
 <h2 className="font-semibold">{t('simulatorPage.pattern')}</h2><div className="flex flex-wrap gap-2">{patterns.map((p)=><Button key={p} variant={pattern===p?'primary':'secondary'} onClick={()=>{setPattern(p);setDeadline(Date.now()+(group?.testDurationSec??60)*1000);setPatternCommand({deviceId:device.id,active:true});}}>{t(`simulatorPage.${names[p]}`)}</Button>)}<Button onClick={()=>{setPattern(null);setDeadline(null);setPatternCommand({deviceId:device.id,active:false});}}>{t('simulatorPage.exit')}</Button></div>
 {deadline!==null&&<p>{t('simulatorPage.remaining',{seconds:Math.max(0,Math.ceil((deadline-now)/1000))})}</p>}
 <ScreenPreview {...(group ?? {frameWidth:1920,frameHeight:1080,x:0,y:0,width:1920,height:1080,fit:'CONTAIN' as const})} pattern={pattern??undefined}/>
 {simulator.isLoading?<Skeleton className="h-24"/>:simulator.error?<ErrorState onRetry={()=>void simulator.refetch()}/>:result?<Banner tone="info" title={t('simulatorPage.reason')}>{result.reason.detail} {result.text??result.mediaIds.join(', ')}</Banner>:<Banner tone="warn">{t('simulatorPage.noVersion')}</Banner>}
 <p className="text-sm text-ink-3">{t('simulatorPage.powerNote')}</p></>}
 </Page>;
}
