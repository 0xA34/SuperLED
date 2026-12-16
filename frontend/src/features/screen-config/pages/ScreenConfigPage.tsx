import { useState } from 'react';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { useDevicesQuery } from '@/features/devices/hooks';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Input, Select, Checkbox } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Banner, EmptyState, ErrorState, Skeleton } from '@/shared/ui/States';
import { ScreenPreview } from '@/shared/ui/ScreenPreview';
import { t } from '@/shared/i18n';
import { computeFit } from '../logic/fit';
import { screenGroupInputSchema, type ScreenGroup, type ScreenGroupInput } from '../types';
import { useCreateScreenGroup, useSaveScreenGroup, useScreenGroups } from '../hooks';

type NumericField = 'frameWidth' | 'frameHeight' | 'x' | 'y' | 'width' | 'height' | 'bitrateKbps' | 'testDurationSec';
const numeric: { field: NumericField; key: string }[] = [ {field:'frameWidth',key:'frameWidth'}, {field:'frameHeight',key:'frameHeight'}, {field:'x',key:'x'}, {field:'y',key:'y'}, {field:'width',key:'width'}, {field:'height',key:'height'}, {field:'bitrateKbps',key:'bitrate'}, {field:'testDurationSec',key:'duration'} ];
function Editor({ group, onCreated }: { group: ScreenGroup; onCreated?: () => void }) {
  const [form, setForm] = useState<ScreenGroupInput>(group); const devices = useDevicesQuery(); const save = useSaveScreenGroup(); const create = useCreateScreenGroup(); const perm = usePermission('screenconfig.manage');
  const valid = screenGroupInputSchema.safeParse(form).success;
  return <div className="grid gap-4 lg:grid-cols-2"><div className="space-y-3"><label className="block text-sm">{t('screenConfig.name')}<Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
    <div className="grid grid-cols-2 gap-3">{numeric.map(({field,key}) => <label key={field} className="text-sm">{t(`screenConfig.${key}`)}<Input type="number" value={form[field]} onChange={(e) => setForm({ ...form, [field]: Number(e.target.value) })} /></label>)}</div>
    <label className="block text-sm">{t('screenConfig.orientation')}<Select value={form.orientation} onChange={(e) => setForm({ ...form, orientation: e.target.value as ScreenGroupInput['orientation'] })}><option value="LANDSCAPE">{t('screenConfig.landscape')}</option><option value="PORTRAIT">{t('screenConfig.portrait')}</option></Select></label>
    <label className="block text-sm">{t('screenConfig.fit')}<Select value={form.fit} onChange={(e) => setForm({ ...form, fit: e.target.value as ScreenGroupInput['fit'] })}><option value="CONTAIN">{t('screenConfig.contain')}</option><option value="COVER">{t('screenConfig.cover')}</option><option value="STRETCH">{t('screenConfig.stretch')}</option></Select></label>
    {form.fit !== 'CONTAIN' && <Banner tone="warn">{t(form.fit === 'COVER' ? 'screenConfig.coverWarning' : 'screenConfig.stretchWarning')}</Banner>}
    <fieldset className="space-y-2"><legend>{t('screenConfig.devices')}</legend>{devices.data?.filter((d) => d.unitId === group.unitId && !d.isRevoked).map((d) => <Checkbox key={d.id} label={d.name} checked={form.deviceIds.includes(d.id)} onChange={(checked) => setForm({ ...form, deviceIds: checked ? [...form.deviceIds, d.id] : form.deviceIds.filter((id) => id !== d.id) })} />)}</fieldset>
    {!valid && <p role="alert" className="text-danger-fg">{t('screenConfig.invalid')}</p>}<Button variant="primary" disabled={!valid} lockedReason={perm.allowed ? null : perm.reason} loading={save.isPending || create.isPending} onClick={() => group.id ? save.mutate({ id: group.id, input: form }) : create.mutate(form, {onSuccess: onCreated})}>{t('screenConfig.save')}</Button></div>
    <div className="space-y-3"><h2 className="font-semibold">{t('screenConfig.preview')}</h2><ScreenPreview {...form} />{valid && form.fit === 'COVER' && (() => { const crop=computeFit({width:1920,height:1080},{width:form.width,height:form.height},'COVER').source; return <p className="text-sm text-ink-2">{t('screenConfig.cropRegion',{x:Math.round(crop.x),y:Math.round(crop.y),width:Math.round(crop.width),height:Math.round(crop.height)})}</p>; })()}<Banner tone="info">{t('screenConfig.actualNote')}</Banner><Banner tone="warn">{t('screenConfig.transcodeNote')}</Banner></div></div>;
}
export default function ScreenConfigPage() {
  const user = useSessionStore((s) => s.user); const scope = useScope(user); const query = useScreenGroups(); const [id, setId] = useState(''); const [adding,setAdding] = useState(false); const [newUnit,setNewUnit] = useState(''); const perm = usePermission('screenconfig.manage');
  const groups = (query.data ?? []).filter((g) => scope.visibleUnitIds.has(g.unitId)); const group = groups.find((g) => g.id === id) ?? groups[0];
  const writable=scope.units.filter((u)=>scope.visibleUnitIds.has(u.id)&&scope.writableUnitIds.has(u.id)); const unitId=writable.some((u)=>u.id===newUnit)?newUnit:writable[0]?.id ?? ''; const fresh:ScreenGroup={id:'',unitId,name:'',frameWidth:1920,frameHeight:1080,x:0,y:0,width:1920,height:1080,orientation:'LANDSCAPE',fit:'CONTAIN',bitrateKbps:8000,testDurationSec:60,deviceIds:[],updatedAt:''};
  return <Page><PageHeader title={t('screenConfig.title')} description={t('screenConfig.description')} srs="mục 3.3 · NT-05" actions={<Button lockedReason={perm.allowed ? null : perm.reason} disabled={!unitId} onClick={()=>setAdding(!adding)}>{t(adding?'screenConfig.cancel':'screenConfig.addGroup')}</Button>} />
    {adding && <><label>{t('screenConfig.selectUnit')}<Select value={unitId} onChange={(e)=>setNewUnit(e.target.value)}>{writable.map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></label><Editor key={`new-${unitId}`} group={fresh} onCreated={()=>setAdding(false)}/></>}
    {adding ? null : query.isLoading || scope.isLoading ? <Skeleton className="h-48" /> : query.error ? <ErrorState onRetry={() => void query.refetch()} /> : !group ? <EmptyState title={t('screenConfig.noGroup')} /> : <><label>{t('screenConfig.group')}<Select value={group.id} onChange={(e) => setId(e.target.value)}>{groups.map((g) => <option value={g.id} key={g.id}>{scope.units.find((u) => u.id === g.unitId)?.name} · {g.name}</option>)}</Select></label><Editor key={group.id} group={group} /></>}
  </Page>;
}
