import { useState } from 'react';
import type { Unit } from '@/shared/types/domain';
import { UnitFeatures } from './UnitFeatures';
import { useManagementMutations } from '../hooks';
import { Button } from '@/shared/ui/Button';
import { Input, Select } from '@/shared/ui/Field';
import { t } from '@/shared/i18n';
import { MOCK_ENABLED } from '@/shared/config/mock';
export function UnitForm({ current, units, close }: { current: Unit | null; units: Unit[]; close: () => void }) {
 const rootId = MOCK_ENABLED ? 'u-root' : 'main';
 const [name,setName]=useState(current?.name ?? ''); const [code,setCode]=useState(current?.code ?? ''); const [parentId,setParent]=useState(current ? current.parentId ?? '' : units[0]?.id ?? ''); const [timezone,setTimezone]=useState(current?.timezone ?? 'Asia/Ho_Chi_Minh'); const m=useManagementMutations();
 const submit=()=>{ if(current) m.updateUnit.mutate({id:current.id,changes:{name,timezone,...(current.id===rootId?{}:{parentId})}},{onSuccess:close}); else m.createUnit.mutate({name,code,parentId,timezone},{onSuccess:close}); };
 return <div className="space-y-3"><label className="block">{t('unitUsers.name')}<Input value={name} onChange={(e)=>setName(e.target.value)} /></label>{!current && <label className="block">{t('unitUsers.code')}<Input value={code} onChange={(e)=>setCode(e.target.value)} /></label>}
 {current?.id!==rootId && <label className="block">{t('unitUsers.parent')}<Select value={parentId} onChange={(e)=>setParent(e.target.value)}>{!MOCK_ENABLED && <option value="">Không có đơn vị cha</option>}{units.filter((u)=>u.id!==current?.id).map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></label>}
 {current && <UnitFeatures unit={current} />}<label className="block">{t('unitUsers.timezone')}<Input value={timezone} onChange={(e)=>setTimezone(e.target.value)} /></label><Button variant="primary" disabled={!name.trim()||!timezone.trim()||(!current&&(!code.trim()||!parentId))} loading={m.createUnit.isPending||m.updateUnit.isPending} onClick={submit}>{t('unitUsers.save')}</Button></div>;
}
