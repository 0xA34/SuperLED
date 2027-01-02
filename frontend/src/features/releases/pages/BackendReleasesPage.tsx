import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backendApiRequest } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { useDevicesQuery } from '@/features/devices/hooks';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Select, Input } from '@/shared/ui/Field';
import { Banner, ErrorState, Skeleton } from '@/shared/ui/States';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { toast } from '@/shared/ui/toast-store';

interface Draft {
  rev: number; author: string; approved: string; reason: string; publication: number;
  body: {
    Lists: { ID: string; Name: string; Items: { Media: string }[] }[];
    Slots: { ID: string; Name: string; List: string; Group?: string; GroupName?: string; GroupBoxes?: string[] }[];
    Fallback: string;
  };
}
type Action = 'approve' | 'reject' | 'publish';
export default function BackendReleasesPage() {
  const user = useSessionStore(s => s.user), scope = useScope(user), qc = useQueryClient();
  const [selected, setSelected] = useState(''), [reason, setReason] = useState(''), [confirm, setConfirm] = useState<Action | null>(null);
  const units = scope.units.filter(u => scope.visibleUnitIds.has(u.id)), unit = units.find(u => u.id === selected) ?? units[0];
  const suffix = `?unit=${encodeURIComponent(unit?.id ?? '')}`;
  const query = useQuery({ queryKey: ['backend-plans', unit?.id], enabled: Boolean(unit), refetchInterval: 5000,
    queryFn: ({ signal }) => backendApiRequest<Draft>(`/plans${suffix}`, { signal }) });
  const preflight = useQuery({ queryKey: ['backend-preflight', unit?.id, query.data?.rev], enabled: Boolean(unit), refetchInterval: 5000,
    queryFn: ({ signal }) => backendApiRequest<{ warnings: string[] }>(`/preflight${suffix}`, { signal }) });
  const devices = useDevicesQuery();
  const action = useMutation({
    mutationFn: async ({ action, rev }: { action: Action; rev: number }) => {
      await backendApiRequest(`/plans/${action}${suffix}`, { method: 'POST', body: { Rev: rev, Reason: reason } });
    },
    onSuccess: () => { setConfirm(null); toast.ok('Đã cập nhật kế hoạch'); void qc.invalidateQueries(); },
    onError: (e: Error) => { setConfirm(null); toast.error('Không cập nhật được kế hoạch', e.message); void query.refetch(); },
  });
  const draft = query.data, canManage = Boolean(user && user.role !== 'OPERATOR' && unit && scope.writableUnitIds.has(unit.id));
  const groupSlots = draft?.body.Slots.filter(s => s.Group && (s.GroupName || canManage)) ?? [];
  const deviceNames = new Map(devices.data?.map(d => [d.id, d.name]));
  const playlistNames = new Map(draft?.body.Lists.map(l => [l.ID, l.Name]));
  const [confirmedRev, setConfirmedRev] = useState(0);
  const openConfirm = (action: Action) => { setConfirmedRev(draft!.rev); setConfirm(action); };
  return <Page><PageHeader title="Phát hành và phiên bản" description="Duyệt và phát hành kế hoạch đã lưu của đơn vị." />
    <label>Đơn vị<Select value={unit?.id ?? ''} onChange={e => { setSelected(e.target.value); setConfirm(null); setReason(''); }}>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></label>
    {scope.error ? <ErrorState onRetry={scope.refetch} /> : query.isLoading ? <Skeleton className="h-40" /> : query.error ? <ErrorState onRetry={() => void query.refetch()} /> : draft && <>
      <section className="panel space-y-3 p-4"><h2 className="font-semibold">Bản nháp r{draft.rev}</h2>
        <p>{draft.body.Lists.length} playlist · {draft.body.Slots.length} lịch phát</p>
        {groupSlots.length > 0 && <div className="space-y-2">
          <h3 className="text-sm font-semibold">Nhóm nhận lịch khi phát hành</h3>
          {groupSlots.map(slot => <div key={slot.ID} className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
            <p className="break-words font-medium">{slot.Name} · {playlistNames.get(slot.List) ?? slot.List}</p>
            {slot.GroupBoxes?.length ? <>
              <p className="mt-1 break-words text-ink-2">{slot.GroupName} · {slot.GroupBoxes.length} màn hình</p>
              <p className="mt-1 max-h-24 overflow-auto break-words text-xs text-ink-3">
                {slot.GroupBoxes.map(id => deviceNames.get(id) ?? id).join(', ')}
              </p>
            </> : <p className="text-danger-fg">Nhóm chưa có màn hình. Hãy cập nhật nhóm trước khi phát hành.</p>}
          </div>)}
        </div>}
        <p>{draft.approved ? `Đã duyệt bởi ${draft.approved}` : 'Chưa duyệt'} · Bản phát hành hiện tại: {draft.publication || 'Chưa có'}</p>
        {draft.reason && <Banner tone="warn">Lý do trả lại: {draft.reason}</Banner>}
        <Input aria-label="Lý do trả lại" placeholder="Lý do trả lại bản nháp" value={reason} onChange={e => setReason(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={!canManage || !draft.rev || draft.author === user?.id || action.isPending} onClick={() => openConfirm('approve')}>Duyệt</Button>
          <Button disabled={!canManage || !draft.rev || !reason.trim() || action.isPending} onClick={() => openConfirm('reject')}>Trả lại</Button>
          <Button variant="primary" disabled={!canManage || !draft.rev || (unit?.features.approvalWorkflow && !draft.approved) || action.isPending} onClick={() => openConfirm('publish')}>Phát hành</Button>
        </div>
      </section>
      {preflight.error ? <ErrorState onRetry={() => void preflight.refetch()} /> : preflight.data?.warnings.map(w => <Banner key={w} tone="warn">{w}</Banner>)}
      <section className="panel space-y-3 p-4"><h2 className="font-semibold">Phiên bản trên thiết bị</h2>
        {devices.error ? <ErrorState onRetry={() => void devices.refetch()} /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Thiết bị</th><th>Đã giao</th><th>Đã nhận</th><th>Đang phát</th></tr></thead>
          <tbody>{devices.data?.filter(d => d.unitId === unit?.id).map(d => <tr key={d.id}><td className="py-2">{d.name}</td><td>{d.releaseDeliveredVersion ?? '—'}</td><td>{d.releaseReceivedVersion ?? '—'}</td><td>{d.releaseActiveVersion ?? '—'}</td></tr>)}</tbody></table></div>}
      </section>
    </>}
    <ConfirmDialog open={!!confirm} onOpenChange={open => { if (!open) setConfirm(null); }} title={confirm === 'publish' ? 'Phát hành kế hoạch?' : confirm === 'approve' ? 'Duyệt bản nháp?' : 'Trả lại bản nháp?'}
      description={`Thao tác áp dụng cho ${unit?.name ?? ''}, bản nháp r${confirmedRev}.`} confirmLabel="Xác nhận" loading={action.isPending}
      onConfirm={() => { if (confirm) action.mutate({ action: confirm, rev: confirmedRev }); }} />
  </Page>;
}
