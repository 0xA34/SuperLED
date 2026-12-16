import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { Textarea } from '@/shared/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/States';
import { StatusBadge } from '@/shared/ui/StatusBadge';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { canApprove } from '@/shared/auth/permissions';
import { useScope } from '@/shared/hooks/useUnits';
import { formatDateTimeShort } from '@/shared/lib/datetime';
import { useDevicesQuery } from '@/features/devices/hooks';
import { useDeliverySimulator, useReleaseAction, useReleaseDetail, useReleasesQuery, type ReleaseAction } from '../hooks';
import type { ReleaseDraftStatus } from '@/shared/types/domain';
import type { PublishIssue } from '@/shared/lib/publish-check';

const statusKey: Record<ReleaseDraftStatus, string> = { DRAFT: 'draft', PENDING_APPROVAL: 'pendingApproval', APPROVED: 'approved', REJECTED: 'rejected', PUBLISHED: 'published' };
function Badge({ status }: { status: ReleaseDraftStatus }) {
  return <StatusBadge tone={status === 'APPROVED' || status === 'PUBLISHED' ? 'ok' : status === 'REJECTED' ? 'danger' : status === 'PENDING_APPROVAL' ? 'warn' : 'idle'}>{t(`status.${statusKey[status]}`)}</StatusBadge>;
}
function Issue({ issue }: { issue: PublishIssue }) {
  const path = issue.refType === 'schedule' ? `/schedules?focus=${encodeURIComponent(issue.refId ?? '')}` : issue.refType === 'playlist' ? `/playlists/${encodeURIComponent(issue.refId ?? '')}` : issue.refType === 'media' ? `/media?focus=${encodeURIComponent(issue.refId ?? '')}` : null;
  return <li className="flex flex-wrap justify-between gap-2 border-b border-line py-2 last:border-0"><span>{t(issue.key, issue.params)}</span>{path && <Link className="text-accent-text underline" to={path}>{t('releases.blockers.goFix')}</Link>}</li>;
}
const panel = 'rounded-md border border-line bg-surface-1 p-4 space-y-3';
export default function ReleasesPage() {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const publish = usePermission('releases.publish');
  const list = useReleasesQuery();
  const devices = useDevicesQuery();
  const sim = useDeliverySimulator();
  const simPermission = usePermission('devices.edit');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [confirm, setConfirm] = useState<ReleaseAction | null>(null);
  const [reason, setReason] = useState('');
  const detail = useReleaseDetail(unitId, historyPage);
  const action = useReleaseAction(unitId);
  const d = detail.data;
  const fmt = (value: string | null | undefined, tz: string) => value ? formatDateTimeShort(value, tz) : '—';
  const writable = !!unitId && scope.writableUnitIds.has(unitId) && (user?.role !== 'OPERATOR' || user.fullUnitAccess);
  const canReview = !!(user && d && writable && canApprove(user, d.draftState).allowed);
  const canPublish = publish.allowed && writable && !!d && !d.blockers.errors.length;
  const act = () => { if (!confirm) return; action.mutate({ action: confirm, reason: confirm === 'reject' ? reason.trim() : undefined }, { onSuccess: () => { setConfirm(null); setReason(''); } }); };
  return <Page>
    <PageHeader title={t('releases.title')} description={t('releases.subtitle')} srs="VH-06 · BE-09 · NT-12" actions={<Button onClick={() => { void list.refetch(); if (unitId) void detail.refetch(); }}>{t('releases.refresh')}</Button>} />
    {!unitId ? <>
      {list.isLoading || scope.isLoading ? <Skeleton className="h-36" /> : list.error ? <ErrorState onRetry={() => void list.refetch()} /> : !list.data?.units.some((u) => scope.visibleUnitIds.has(u.unitId)) ? <EmptyState title={t('releases.empty.title')} description={t('releases.empty.description')} /> :
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.data.units.filter((u) => scope.visibleUnitIds.has(u.unitId)).map((u) => <button key={u.unitId} onClick={() => { setHistoryPage(1); setUnitId(u.unitId); }} className={`${panel} text-left hover:border-accent-line`}>
        <div className="flex justify-between gap-3"><strong>{u.unitName}</strong><Badge status={u.status} /></div><p className="text-sm text-ink-2">{t(u.approvalWorkflow ? 'releases.unit.approvalOn' : 'releases.unit.approvalOff')}</p><p className="text-xs text-ink-3">{t('releases.unit.devices', { count: u.deviceCount })} · {t('releases.unit.blockers', { count: u.blockerCount })} · {t('releases.unit.warnings', { count: u.warningCount })}</p><p className="text-xs text-ink-3">{u.lastPublishedAt ? t('releases.unit.lastPublished', { time: fmt(u.lastPublishedAt, u.timezone) }) : t('releases.unit.neverPublished')}</p>
      </button>)}</div>}
    </> : <>
      <Button size="sm" onClick={() => setUnitId(null)}>{t('releases.detail.back')}</Button>
      {detail.isLoading ? <Skeleton className="h-48" /> : detail.error ? <ErrorState onRetry={() => void detail.refetch()} /> : d && <>
        <div className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">{d.unit.name}</h2><p className="text-xs text-ink-3">{t('releases.detail.timezone', { tz: d.unit.timezone })} · {t(d.unit.approvalWorkflow ? 'releases.unit.approvalOn' : 'releases.unit.approvalOff')}</p></div><Badge status={d.draftState.status} /></div>
          <p>{t('releases.detail.draftCounts', { schedules: d.draft.scheduleCount, playlists: d.draft.playlistCount, files: d.draft.fileCount, devices: d.draft.targetDeviceCount })}</p><p className="text-xs text-ink-3">{t('releases.detail.draftAuthor', { name: d.draftState.authorName })} · {t('releases.detail.draftHash', { suffix: d.draft.hashSuffix })}</p>
          {d.draftState.submittedAt && <p className="text-sm">{t('releases.workflow.submittedBy', { name: d.draftState.authorName, time: fmt(d.draftState.submittedAt, d.unit.timezone) })}</p>}
          {d.draftState.approvedAt && <p className="text-sm">{t('releases.workflow.approvedBy', { name: d.draftState.approvedByName ?? '—', time: fmt(d.draftState.approvedAt, d.unit.timezone) })}</p>}
          {d.draftState.rejectReason && <p className="text-sm text-danger-fg">{t('releases.workflow.rejectReason', { reason: d.draftState.rejectReason })}</p>}
          <div className="flex flex-wrap gap-2">{d.unit.approvalWorkflow && <><Button onClick={() => setConfirm('submit')} disabled={!canPublish || d.draftState.status === 'APPROVED'}>{t(d.draftState.status === 'REJECTED' ? 'releases.workflow.resubmit' : 'releases.workflow.submit')}</Button><Button onClick={() => setConfirm('approve')} disabled={!canReview}>{t('releases.workflow.approve')}</Button><Button variant="danger" onClick={() => setConfirm('reject')} disabled={!canReview}>{t('releases.workflow.reject')}</Button></>}<Button variant="primary" onClick={() => setConfirm('publish')} disabled={!canPublish || (d.unit.approvalWorkflow && d.draftState.status !== 'APPROVED')}>{t('releases.workflow.publish')}</Button></div>
          {user && d.draftState.authorId === user.id && d.draftState.status === 'PENDING_APPROVAL' && <p className="text-xs text-ink-3">{t('releases.workflow.selfNote')}</p>}
        </div>
        <section className={panel}><h2 className="font-semibold">{t('releases.blockers.title')} ({d.blockers.errors.length})</h2>{d.blockers.errors.length ? <ul className="text-sm">{d.blockers.errors.map((i, n) => <Issue key={`${i.code}-${n}`} issue={i} />)}</ul> : <p className="text-sm text-ink-2">{t('releases.blockers.noBlockers')}</p>}{d.blockers.warnings.length > 0 && <><h3 className="font-semibold">{t('releases.blockers.warningsTitle')}</h3><ul className="text-sm">{d.blockers.warnings.map((i,n) => <Issue key={`${i.code}-${n}`} issue={i} />)}</ul></>}</section>
        <section className={panel}><h2 className="font-semibold">{t('releases.diff.title')}</h2><p className="text-sm text-ink-2">{d.active ? t('releases.detail.activePublishedBy', { name: d.active.publishedByName, time: fmt(d.active.publishedAt, d.unit.timezone) }) : t('releases.diff.noActive')}</p><p className="text-sm">{t('releases.diff.filesSummary', d.diff.fileCounts)} · {t('releases.diff.affected', { count: d.diff.affectedDeviceCount })}</p><ul className="text-sm space-y-1">{d.diff.files.filter((f) => f.change !== 'UNCHANGED').map((f) => <li key={f.mediaId}>{t(`releases.diff.fileChange.${f.change}`)}: {f.name}{f.oldName ? ` ← ${f.oldName}` : ''}</li>)}{d.diff.schedules.map((s) => <li key={s.id}>{t(`releases.diff.scheduleChange.${s.change}`)}: {s.title}{s.fields.length ? ` (${s.fields.map((f) => t(`releases.diff.scheduleFields.${f}`)).join(', ')})` : ''}</li>)}{d.diff.addedTargets.length > 0 && <li>{t('releases.diff.addedTargets', { names: d.diff.addedTargets.map((x) => x.name).join(', ') })}</li>}{d.diff.removedTargets.length > 0 && <li>{t('releases.diff.removedTargets', { names: d.diff.removedTargets.map((x) => x.name).join(', ') })}</li>}</ul></section>
        <section className={panel}><h2 className="font-semibold">{t('releases.delivery.title')}</h2><p className="text-sm text-ink-3">{t('releases.delivery.hint')}</p>{!d.active ? <p>{t('releases.delivery.noRelease')}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['colDevice','colDelivered','colReceived','colActive','colProgress','colError'].map((k) => <th key={k} className="border-b border-line p-2">{t(`releases.delivery.${k}`)}</th>)}</tr></thead><tbody>{d.active.versionByDevice.map((x) => { const device = devices.data?.find((v) => v.id === x.deviceId); const ver = (n: number | null | undefined) => n ? `v${n}` : '—'; return <tr key={x.deviceId} className="border-b border-line"><td className="p-2">{x.deviceName}</td><td className="p-2">{ver(device?.releaseDeliveredVersion ?? x.version)}</td><td className="p-2">{ver(device?.releaseReceivedVersion)}</td><td className="p-2">{ver(device?.releaseActiveVersion)}</td><td className="p-2">{(() => { const job = d.deliveryProgress.find((j) => j.deviceId === x.deviceId); return job ? device?.simNetworkUp === false ? t('releases.delivery.waitingDevice') : job.waitingWindow ? `${t('status.waitingWindow')}${job.riskLate ? ` · ${t('downloadPolicyPage.risk')}` : ''}` : job.phase === 'RECEIVE' ? t('releases.delivery.receiving', { pct: job.progress }) : t('releases.delivery.activating') : device && !device.isOnline && (device.releaseDeliveredVersion ?? 0) > (device.releaseActiveVersion ?? 0) ? t('releases.delivery.waitingDevice') : '—'; })()}</td><td className="p-2">{device?.lastError?.message ?? '—'}{import.meta.env.DEV && device && simPermission.allowed && <div className="flex flex-wrap gap-1 mt-2">{(['CHECKSUM_MISMATCH', 'MISSING_FILE', 'retry', 'off'] as const).map((mode) => <Button key={mode} size="xs" disabled={sim.isPending} onClick={() => sim.mutate({ deviceId: x.deviceId, mode })}>{t(`releases.delivery.${{CHECKSUM_MISMATCH: 'simFailChecksum', MISSING_FILE: 'simFailMissing', retry: 'simRetry', off: 'simOff'}[mode]}`)}</Button>)}</div>}</td></tr>; })}</tbody></table></div>}</section>
        <section className={panel}><h2 className="font-semibold">{t('releases.history.title')}</h2>{d.history.length === 0 ? <p>{t('releases.history.none')}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['colTime', 'colBy', 'colApprovedBy', 'colFiles', 'colDevices', 'colHash'].map((k) => <th key={k} className="border-b border-line p-2">{t(`releases.history.${k}`)}</th>)}</tr></thead><tbody>{d.history.map((r) => <tr key={r.id} className="border-b border-line"><td className="p-2">{fmt(r.publishedAt, d.unit.timezone)}</td><td className="p-2">{r.publishedByName}</td><td className="p-2">{r.approvedByName ?? '—'}</td><td className="p-2">{r.fileCount}</td><td className="p-2">{r.deviceCount}</td><td className="p-2 font-mono">{r.hash}</td></tr>)}</tbody></table></div>}{d.historyTotal > 20 && <div className="flex items-center gap-2"><Button size="sm" disabled={historyPage <= 1} onClick={() => setHistoryPage((p) => p - 1)}>{t('releases.history.previous')}</Button><span>{t('releases.history.page', {page: historyPage, total: Math.ceil(d.historyTotal / 20)})}</span><Button size="sm" disabled={historyPage * 20 >= d.historyTotal} onClick={() => setHistoryPage((p) => p + 1)}>{t('releases.history.next')}</Button></div>}</section>
      </>}
    </>}
    <ConfirmDialog open={!!confirm} onOpenChange={(open) => { if (!open) { setConfirm(null); setReason(''); } }} title={t(`releases.workflow.${confirm === 'reject' ? 'rejectTitle' : confirm ?? 'publish'}`)} description={t(confirm === 'reject' ? 'releases.workflow.rejectDesc' : 'releases.workflow.reviewHint')} confirmLabel={t(`releases.workflow.${confirm ?? 'publish'}`)} tone={confirm === 'reject' ? 'danger' : 'primary'} loading={action.isPending} confirmDisabled={confirm === 'reject' && !reason.trim()} onConfirm={act}>{confirm === 'reject' && <Textarea aria-label={t('releases.workflow.rejectDesc')} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('releases.workflow.rejectPlaceholder')} />}</ConfirmDialog>
  </Page>;
}
