import { useState } from 'react';
import type { Unit } from '@/shared/types/domain';
import type { DeviceDto } from '@/features/devices/types';
import type { UserAccountDto } from '../types';
import { useManagementMutations } from '../hooks';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { Input, Select, Checkbox } from '@/shared/ui/Field';
import { t } from '@/shared/i18n';

type Form = Omit<UserAccountDto,'id'|'createdAt'> & { password: string };
export function UserForm({ current, units, devices, canGrantSuper, close }: { current: UserAccountDto | null; units: Unit[]; devices: DeviceDto[]; canGrantSuper: boolean; close: () => void }) {
 const [form, setForm] = useState<Form>(() => current ? { username:current.username,email:current.email,fullName:current.fullName,role:current.role,unitId:current.unitId,isActive:current.isActive,scopeGrants:current.scopeGrants,assignedDeviceIds:current.assignedDeviceIds,fullUnitAccess:current.fullUnitAccess,password:'' } : { username:'',email:undefined,fullName:'',role:'OPERATOR',unitId:units[0]?.id ?? '',isActive:true,scopeGrants:[],assignedDeviceIds:[],fullUnitAccess:false,password:'' });
 const m = useManagementMutations();
 const [confirmLock,setConfirmLock] = useState(false);
 const submit = () => {
  if (current) { const { username: _username, password: _password, ...changes } = form; m.updateUser.mutate({id:current.id,changes},{onSuccess:close}); }
  else m.createUser.mutate(form,{onSuccess:close});
 };
 return <div className="space-y-3"><p className="text-sm text-ink-3">{t('unitUsers.grantHint')}</p>
  {!current && <><label className="block">{t('unitUsers.username')}<Input value={form.username} onChange={(e)=>setForm({...form,username:e.target.value})} /></label><label className="block">{t('unitUsers.password')}<Input type="password" value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} /></label></>}
  <label className="block">{t('unitUsers.email')}<Input type="email" value={form.email??''} onChange={(e)=>setForm({...form,email:e.target.value||undefined})} /></label>
  <label className="block">{t('unitUsers.fullName')}<Input value={form.fullName} onChange={(e)=>setForm({...form,fullName:e.target.value})} /></label>
  <label className="block">{t('unitUsers.role')}<Select value={form.role} onChange={(e)=>setForm({...form,role:e.target.value as Form['role']})}>{(['SUPER_ADMIN','UNIT_ADMIN','OPERATOR'] as const).filter((v)=>canGrantSuper || v !== 'SUPER_ADMIN').map((v)=><option key={v} value={v}>{t(`roles.${v}`)}</option>)}</Select></label>
  <label className="block">{t('unitUsers.units')}<Select value={form.unitId} onChange={(e)=>setForm({...form,unitId:e.target.value})}>{units.map((u)=><option key={u.id} value={u.id}>{u.name}</option>)}</Select></label>
  <Checkbox label={t('unitUsers.active')} checked={form.isActive} onChange={(v)=>setForm({...form,isActive:v})} /><Checkbox label={t('unitUsers.fullAccess')} checked={form.fullUnitAccess} onChange={(v)=>setForm({...form,fullUnitAccess:v})} />
  <fieldset className="space-y-2"><legend>{t('unitUsers.scope')}</legend>{units.map((u)=>{ const grant=form.scopeGrants.find((g)=>g.unitId===u.id); return <div key={u.id}><Checkbox label={u.name} checked={!!grant} onChange={(v)=>setForm({...form,scopeGrants:v?[...form.scopeGrants,{unitId:u.id,includeDescendants:false}]:form.scopeGrants.filter((g)=>g.unitId!==u.id)})} />{grant && <div className="ml-6"><Checkbox label={t('unitUsers.childScope')} checked={grant.includeDescendants} onChange={(v)=>setForm({...form,scopeGrants:form.scopeGrants.map((g)=>g.unitId===u.id?{...g,includeDescendants:v}:g)})} /></div>}</div>; })}</fieldset>
  <fieldset className="space-y-2"><legend>{t('unitUsers.deviceScope')}</legend>{devices.map((d)=><Checkbox key={d.id} label={d.name} checked={form.assignedDeviceIds.includes(d.id)} onChange={(v)=>setForm({...form,assignedDeviceIds:v?[...form.assignedDeviceIds,d.id]:form.assignedDeviceIds.filter((id)=>id!==d.id)})} />)}</fieldset>
  <Button variant="primary" disabled={!form.fullName.trim() || !form.unitId || (!current && (!form.username.trim() || form.password.length<8))} loading={m.updateUser.isPending||m.createUser.isPending} onClick={()=>{if(current?.isActive && !form.isActive)setConfirmLock(true);else submit();}}>{t('unitUsers.save')}</Button>
  <ConfirmDialog open={confirmLock} onOpenChange={setConfirmLock} title={t('unitUsers.lockConfirmTitle')} description={t('unitUsers.lockConfirmHint')} confirmLabel={t('unitUsers.lockConfirmAction')} loading={m.updateUser.isPending} onConfirm={()=>{setConfirmLock(false);submit();}}/>
 </div>;
}
