import { useState } from 'react';
import { ApiError } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { usePermission } from '@/shared/auth/usePermission';
import { useDevicesQuery } from '@/features/devices/hooks';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Dialog, ConfirmDialog } from '@/shared/ui/Dialog';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { AccountStateBadge } from '@/shared/ui/WorkflowBadges';
import { EmptyState } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import type { ScopeNode } from '@/shared/lib/scope';
import type { Unit } from '@/shared/types/domain';
import type { UserAccountDto } from '../types';
import { useManagementMutations, useUsersQuery } from '../hooks';
import { UnitForm } from '../components/UnitForm';
import { UserForm } from '../components/UserForm';
import { BackendUserForm } from '../components/BackendUserForm';
import { MOCK_ENABLED } from '@/shared/config/mock';

const UserEditor = MOCK_ENABLED ? UserForm : BackendUserForm;

export default function UnitsUsersPage() {
 const user=useSessionStore((s)=>s.user); const scope=useScope(user); const unitPerm=usePermission('units.manage'); const userPerm=usePermission('users.manage'); const users=useUsersQuery(); const devices=useDevicesQuery(); const m=useManagementMutations();
 const [blockers,setBlockers]=useState<string[]>([]); const [unitEdit,setUnitEdit]=useState<Unit|null|undefined>(undefined); const [userEdit,setUserEdit]=useState<UserAccountDto|null|undefined>(undefined); const [remove,setRemove]=useState<Unit|null>(null);
 const flat=(nodes:ScopeNode[]):ScopeNode[]=>nodes.flatMap((n)=>[n,...flat(n.children)]); const nodes=flat(scope.scopeTree).filter((n)=>n.readable&&scope.visibleUnitIds.has(n.unit.id)); const depths=new Map(nodes.map((n)=>[n.unit.id,n.depth])); const visibleUnits=nodes.map((n)=>n.unit); const writableUnits=scope.units.filter((u)=>scope.writableUnitIds.has(u.id)); const visibleUsers=(users.data??[]).filter((u)=>scope.visibleUnitIds.has(u.unitId));
 const unitsCols: Column<Unit>[]=[{key:'name',header:t('unitUsers.name'),cell:(u)=><span style={{paddingLeft:`${(depths.get(u.id)??0)*16}px`}}>{u.name}</span>},{key:'code',header:t('unitUsers.code'),cell:(u)=>u.code},{key:'parent',header:t('unitUsers.parent'),cell:(u)=>scope.units.find((p)=>p.id===u.parentId)?.name??'—'},{key:'tz',header:t('unitUsers.timezone'),cell:(u)=>u.timezone},{key:'actions',header:'',cell:(u)=><div className="flex gap-2"><Button size="xs" lockedReason={unitPerm.allowed?null:unitPerm.reason} onClick={()=>setUnitEdit(u)}>{t('unitUsers.edit')}</Button><Button size="xs" variant="danger" lockedReason={unitPerm.allowed?null:unitPerm.reason} onClick={()=>{setBlockers([]);setRemove(u);}}>{t('unitUsers.remove')}</Button></div>}];
 const usersCols: Column<UserAccountDto>[]=[{key:'username',header:t('unitUsers.user'),cell:(u)=>u.username},{key:'name',header:t('unitUsers.fullName'),cell:(u)=>u.fullName},{key:'role',header:t('unitUsers.role'),cell:(u)=>t(`roles.${u.role}`)},{key:'unit',header:t('unitUsers.units'),cell:(u)=>scope.units.find((x)=>x.id===u.unitId)?.name??u.unitId},{key:'status',header:t('unitUsers.status'),cell:(u)=><AccountStateBadge active={u.isActive}/>},{key:'actions',header:'',cell:(u)=><Button size="xs" lockedReason={userPerm.allowed?null:userPerm.reason} onClick={()=>setUserEdit(u)}>{t('unitUsers.edit')}</Button>}];
 return <Page><PageHeader title={t('unitUsers.title')} description={t('unitUsers.description')} srs="FE-05 · BE-04/05" />
 <div className="flex items-center justify-between"><h2 className="font-semibold">{t('unitUsers.units')}</h2><Button lockedReason={unitPerm.allowed?null:unitPerm.reason} onClick={()=>setUnitEdit(null)}>{t('unitUsers.addUnit')}</Button></div>
 <DataTable columns={unitsCols} rows={visibleUnits} rowKey={(u)=>u.id} loading={scope.isLoading} error={scope.error} onRetry={scope.refetch} empty={<EmptyState title={t('unitUsers.noUnits')} />} paginate />
 <div className="flex items-center justify-between"><h2 className="font-semibold">{t('unitUsers.users')}</h2><Button lockedReason={userPerm.allowed?null:userPerm.reason} onClick={()=>setUserEdit(null)}>{t('unitUsers.createUser')}</Button></div>
 <DataTable columns={usersCols} rows={visibleUsers} rowKey={(u)=>u.id} loading={users.isLoading} error={users.error} onRetry={()=>void users.refetch()} empty={<EmptyState title={t('unitUsers.noUsers')} />} paginate />
 <Dialog open={unitEdit!==undefined} onOpenChange={(v)=>{if(!v)setUnitEdit(undefined);}} title={t(unitEdit?'unitUsers.unitEdit':'unitUsers.addUnit')}>{unitEdit!==undefined&&<UnitForm key={unitEdit?.id??'new'} current={unitEdit} units={writableUnits} close={()=>setUnitEdit(undefined)} />}</Dialog>
 <Dialog open={userEdit!==undefined} onOpenChange={(v)=>{if(!v)setUserEdit(undefined);}} title={t(userEdit?'unitUsers.userEdit':'unitUsers.createUser')}>{userEdit!==undefined&&<UserEditor key={userEdit?.id??'new'} current={userEdit} units={writableUnits} devices={(devices.data??[]).filter((d)=>scope.writableUnitIds.has(d.unitId))} canGrantSuper={user?.role==='SUPER_ADMIN'} close={()=>setUserEdit(undefined)} />}</Dialog>
 <ConfirmDialog open={!!remove} onOpenChange={(v)=>{if(!v)setRemove(null);}} title={t('unitUsers.confirmRemove')} description={t('unitUsers.removeHint')} confirmLabel={t('unitUsers.remove')} onConfirm={()=>{if(remove)m.deleteUnit.mutate(remove.id,{onSuccess:()=>setRemove(null),onError:(e)=>{ if(e instanceof ApiError && e.code==='UNIT_IN_USE' && e.details && typeof e.details==='object'){ const record=e.details as Record<string,unknown>; setBlockers(Object.entries(record).flatMap(([key,value])=>Array.isArray(value)?value.map((x: {name?:string})=>`${key}: ${x.name ?? ''}`):[])); } }});}} loading={m.deleteUnit.isPending}>{blockers.length>0&&<ul>{blockers.map((b,i)=><li key={`${b}-${i}`}>{b}</li>)}</ul>}</ConfirmDialog>
 </Page>;
}
