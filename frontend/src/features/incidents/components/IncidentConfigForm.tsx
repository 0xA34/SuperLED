import { useState } from 'react';
import { Input } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { t } from '@/shared/i18n';
import { incidentConfigSchema, type IncidentConfig } from '../types';
import { useUsersQuery } from '@/features/units-users/hooks';
import { useSaveIncidentConfig } from '../hooks';
export function IncidentConfigForm({ config }: {config:IncidentConfig}) {
 const [emails,setEmails]=useState(config.recipients.join(', ')); const [disconnect,setDisconnect]=useState(config.disconnectedMinutes); const [missing,setMissing]=useState(config.missingMinutes); const save=useSaveIncidentConfig(); const users=useUsersQuery();
 const input={unitId:config.unitId,recipients:emails.split(',').map((s)=>s.trim()).filter(Boolean),disconnectedMinutes:disconnect,missingMinutes:missing}; const valid=incidentConfigSchema.safeParse(input).success;
 return <div className="space-y-3"><p className="text-sm text-ink-3">{t('incidentPage.availableRecipients')}: {(users.data??[]).filter((u)=>u.isActive&&u.email).map((u)=>`${u.fullName} (${u.email})`).join(', ')||'—'}</p><label className="block">{t('incidentPage.recipients')}<Input value={emails} onChange={(e)=>setEmails(e.target.value)} /></label><label className="block">{t('incidentPage.disconnectThreshold')}<Input type="number" min={0} value={disconnect} onChange={(e)=>setDisconnect(Number(e.target.value))}/></label><label className="block">{t('incidentPage.missingThreshold')}<Input type="number" min={0} value={missing} onChange={(e)=>setMissing(Number(e.target.value))}/></label>{!valid&&<p role="alert" className="text-danger-fg">{t('incidentPage.invalid')}</p>}<Button variant="primary" disabled={!valid} loading={save.isPending} onClick={()=>save.mutate(input)}>{t('incidentPage.save')}</Button></div>;
}
