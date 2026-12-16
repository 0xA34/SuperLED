import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/lib/api';
import { usePermission } from '@/shared/auth/usePermission';
import { Checkbox } from '@/shared/ui/Field';
import { toast } from '@/shared/ui/toast-store';
import { FEATURE_KEYS, type FeatureKey, type Unit } from '@/shared/types/domain';
import { t } from '@/shared/i18n';
/** FE-05: cờ chỉ sửa khi có settings.flags; server cũng kiểm tra lại. */
export function UnitFeatures({unit}:{unit:Unit}) {
 const permission=usePermission('settings.flags');const qc=useQueryClient();const [features,setFeatures]=useState(unit.features);
 const change=useMutation({mutationFn:({key,value}:{key:FeatureKey;value:boolean})=>api.patch(`/units/${encodeURIComponent(unit.id)}/features`,{features:{[key]:value}}),onSuccess:(_data,vars)=>{setFeatures((prev)=>({...prev,[vars.key]:vars.value}));toast.ok(t('unitUsers.saved'));void qc.invalidateQueries({queryKey:['units']});},onError:(e:Error)=>toast.error(t('unitUsers.failed'),e.message)});
 return <fieldset className="space-y-2"><legend>{t('unitUsers.features')}</legend>{FEATURE_KEYS.map((key)=><Checkbox key={key} label={t(`unitUsers.${key}`)} checked={features[key]} disabled={!permission.allowed||change.isPending} onChange={(value)=>change.mutate({key,value})} />)}</fieldset>;
}
