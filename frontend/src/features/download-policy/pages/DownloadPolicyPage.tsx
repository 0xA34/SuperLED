import { useState } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { Page,PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Checkbox,Input,Select } from '@/shared/ui/Field';
import { Banner,EmptyState,ErrorState,Skeleton } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { downloadPolicySchema,type DownloadPolicy } from '../types';
import { useDownloadPolicy,useSaveDownloadPolicy } from '../hooks';
const names=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
function Editor({policy}:{policy:DownloadPolicy}){
 const [form,setForm]=useState(policy);const perm=usePermission('downloadpolicy.manage');const save=useSaveDownloadPolicy();
 const time=(n:number)=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
 const minute=(s:string)=>{const [h,m]=s.split(':').map(Number);return (h??0)*60+(m??0);};const valid=downloadPolicySchema.safeParse(form).success;
 return <div className="space-y-3"><div className="grid grid-cols-2 gap-3"><label>{t('downloadPolicyPage.start')}<Input type="time" value={time(form.startMin)} onChange={(e)=>setForm({...form,startMin:minute(e.target.value)})}/></label><label>{t('downloadPolicyPage.end')}<Input type="time" value={time(form.endMin)} onChange={(e)=>setForm({...form,endMin:minute(e.target.value)})}/></label></div>
 <fieldset className="flex flex-wrap gap-3"><legend>{t('downloadPolicyPage.days')}</legend>{names.map((name,i)=><Checkbox key={name} label={t(`downloadPolicyPage.${name}`)} checked={form.days.includes(i+1)} onChange={(v)=>setForm({...form,days:v?[...form.days,i+1].sort():form.days.filter((n)=>n!==i+1)})}/>)}</fieldset>
 <label>{t('downloadPolicyPage.rate')}<Input type="number" min={1} value={form.bytesPerSecond} onChange={(e)=>setForm({...form,bytesPerSecond:Number(e.target.value)})}/></label>
 <label>{t('downloadPolicyPage.scope')}<Select value={form.scope} onChange={(e)=>setForm({...form,scope:e.target.value as DownloadPolicy['scope']})}><option value="PER_DEVICE">{t('downloadPolicyPage.perDevice')}</option><option value="SITE">{t('downloadPolicyPage.site')}</option></Select></label>
 {!valid&&<p role="alert">{t('downloadPolicyPage.invalid')}</p>}<Button variant="primary" disabled={!valid} lockedReason={perm.allowed?null:perm.reason} loading={save.isPending} onClick={()=>save.mutate(form)}>{t('downloadPolicyPage.save')}</Button></div>;
}
export default function DownloadPolicyPage(){const user=useSessionStore((s)=>s.user);const scope=useScope(user);const [id,setId]=useState('');const units=scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)&&u.features.downloadPolicy);const unit=units.find((u)=>u.id===id)??units[0];const query=useDownloadPolicy(unit?.id??null);
 return <Page><PageHeader title={t('downloadPolicyPage.title')} description={t('downloadPolicyPage.description')} srs="VH-07 · NT-13"/><Banner tone="info">{t('downloadPolicyPage.note')}</Banner>{scope.isLoading?<Skeleton className="h-40"/>:!unit?<EmptyState title={t('downloadPolicyPage.none')}/>:<><label>{t('downloadPolicyPage.unit')}<Select value={unit.id} onChange={(e)=>setId(e.target.value)}>{units.map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></label>{query.isLoading?<Skeleton className="h-40"/>:query.error?<ErrorState onRetry={()=>void query.refetch()}/>:query.data&&<Editor key={`${unit.id}:${JSON.stringify(query.data)}`} policy={query.data}/>}</>}</Page>;
}
