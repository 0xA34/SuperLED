import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backendApiRequest } from '@/shared/lib/api';
import { useMediaQuery } from '@/features/media/hooks';
import { useDevicesQuery } from '@/features/devices/hooks';
import { Input, Select } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { ErrorState, Banner } from '@/shared/ui/States';
import { fromDatetimeLocalInTz } from '@/shared/lib/datetime';
import { toast } from '@/shared/ui/toast-store';

interface Plan { Lists: unknown[]; Slots: unknown[]; Fallback: string }
interface Draft { rev: number; body: Plan }
export function BackendPlanTools({ unitId, timezone, canManage }: { unitId: string; timezone: string; canManage: boolean }) {
  const suffix = `?unit=${encodeURIComponent(unitId)}`, qc = useQueryClient();
  const [fallback, setFallback] = useState<string | null>(null), [box, setBox] = useState(''), [at, setAt] = useState('');
  const media = useMediaQuery(), devices = useDevicesQuery();
  const draft = useQuery({ queryKey: ['backend-plans', unitId], queryFn: ({ signal }) => backendApiRequest<Draft>(`/plans${suffix}`, { signal }) });
  const save = useMutation({
    mutationFn: () => backendApiRequest(`/plans/save${suffix}`, { method: 'POST', body: { Rev: draft.data!.rev, Body: { ...draft.data!.body, Fallback: fallback ?? draft.data!.body.Fallback } } }),
    onSuccess: () => { setFallback(null); toast.ok('Đã lưu nội dung mặc định'); void qc.invalidateQueries(); },
    onError: (e: Error) => { toast.error('Không lưu được nội dung mặc định', e.message); void draft.refetch(); },
  });
  const preview = useMutation({
    mutationFn: () => backendApiRequest<{ version: number; slot: { Name: string; List: string } | null; fallback?: string }>(`/preview${suffix}&box=${encodeURIComponent(box)}&at=${encodeURIComponent(fromDatetimeLocalInTz(at, timezone)!)}`),
  });
  const selected = fallback ?? draft.data?.body.Fallback ?? '';
  return <section className="panel space-y-4 p-4">
    <h2 className="font-semibold">Nội dung mặc định</h2>
    {draft.error ? <ErrorState onRetry={() => void draft.refetch()} /> : <>
      <label>Tệp phát khi không có lịch hiệu lực<Select value={selected} onChange={e => setFallback(e.target.value)}>
        <option value="">Không có</option>
        {selected && !media.data?.media.some(m => m.id === selected) && <option value={selected}>{selected} (tệp hiện tại)</option>}
        {media.data?.media.filter(m => m.unitId === unitId && m.status === 'READY').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </Select></label>
      {media.error && <ErrorState onRetry={() => void media.refetch()} />}
      <Button disabled={!canManage || !draft.data} loading={save.isPending} onClick={() => save.mutate()}>Lưu nội dung mặc định</Button>
    </>}
    <h2 className="font-semibold">Kiểm tra lịch đã phát hành trên máy chủ</h2>
    <label>Thiết bị<Select value={box} onChange={e => { setBox(e.target.value); preview.reset(); }}><option value="">Chọn Box</option>
      {devices.data?.filter(d => d.unitId === unitId && !d.isRevoked).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
    </Select></label>
    <label>Thời điểm ({timezone})<Input type="datetime-local" value={at} onChange={e => { setAt(e.target.value); preview.reset(); }} /></label>
    <Button disabled={!box || !fromDatetimeLocalInTz(at, timezone)} loading={preview.isPending} onClick={() => preview.mutate()}>Xem kết quả</Button>
    {preview.error && <Banner tone="warn">{preview.error.message}</Banner>}
    {preview.data && <Banner tone="info">Phiên bản {preview.data.version}: {preview.data.slot ? `${preview.data.slot.Name} · playlist ${preview.data.slot.List}` : preview.data.fallback ? `Nội dung mặc định ${media.data?.media.find(m => m.id === preview.data!.fallback)?.name ?? preview.data.fallback}` : 'Không có nội dung hiệu lực'}</Banner>}
  </section>;
}
