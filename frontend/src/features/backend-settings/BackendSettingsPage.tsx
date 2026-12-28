import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backendApiRequest } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input, Select, Checkbox } from '@/shared/ui/Field';
import { Banner, ErrorState, Skeleton } from '@/shared/ui/States';
import { toast } from '@/shared/ui/toast-store';
import { backendConfigSchema, configErrors, type BackendConfig as Config } from '@/shared/lib/backend-config';
type Section = 'screen' | 'download' | 'incidents';
const labels: Partial<Record<keyof Config, string>> = {
  Width: 'Chiều rộng khung mã hóa (px)', Height: 'Chiều cao khung mã hóa (px)', X: 'Tọa độ X', Y: 'Tọa độ Y',
  W: 'Chiều rộng vùng ảnh (px)', H: 'Chiều cao vùng ảnh (px)', Bitrate: 'Bitrate (Kbps)',
  BoxKbps: 'Băng thông mỗi Box (Kbps, 0 = không giới hạn)', SiteKbps: 'Băng thông toàn điểm (Kbps, 0 = không giới hạn)',
  EmailDelay: 'Thời gian chờ gửi email (giây)',
};
const fields: Record<Section, (keyof Config)[]> = {
  screen: ['Width', 'Height', 'X', 'Y', 'W', 'H', 'Bitrate'], download: ['BoxKbps', 'SiteKbps'], incidents: ['EmailDelay'],
};

function Editor({ config, unitId, section }: { config: Config; unitId: string; section: Section }) {
  const [form, setForm] = useState(config);
  const [baseline, setBaseline] = useState(config);
  const user = useSessionStore(s => s.user);
  const qc = useQueryClient();
  const errors = configErrors(form);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const save = useMutation({
    mutationFn: async () => {
      // Merge only edited fields into the latest config, preserving other settings.
      const latest = await backendApiRequest<Config>(`/config?unit=${encodeURIComponent(unitId)}`);
      const changes = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== baseline[k as keyof Config]));
      const body = backendConfigSchema.parse({ ...latest, ...changes });
      await backendApiRequest(`/config?unit=${encodeURIComponent(unitId)}`, { method: 'PUT', body });
      return body;
    },
    onSuccess: saved => { setForm(saved); setBaseline(saved); toast.ok('Đã lưu cấu hình'); void qc.invalidateQueries(); },
    onError: (e: Error) => toast.error('Không lưu được cấu hình', e.message),
  });
  return <form className="panel space-y-4 p-4" onSubmit={e => { e.preventDefault(); if (!errors.length && dirty && user?.role !== 'OPERATOR') save.mutate(); }}>
    {JSON.stringify(config) !== JSON.stringify(baseline) && <Banner tone="info">Máy chủ có cấu hình mới. Bạn có thể tiếp tục sửa; các trường khác sẽ được giữ nguyên khi lưu.
      <Button type="button" size="sm" onClick={() => { setBaseline(config); setForm(config); }}>Tải cấu hình mới</Button>
    </Banner>}
    <div className="grid gap-4 md:grid-cols-2">{fields[section].map(field => <label key={field} className="text-sm">{labels[field]}
      <Input type="number" required min={0} value={Number(form[field])} onChange={e => setForm({ ...form, [field]: Number(e.target.value) })} />
    </label>)}</div>
    {section === 'screen' && <>
      <label className="block text-sm">Cách hiển thị<Select value={form.Fit} onChange={e => setForm({ ...form, Fit: e.target.value as Config['Fit'] })}>
        <option value="contain">Vừa khung (contain)</option><option value="cover">Phủ kín (cover)</option><option value="stretch">Kéo giãn (stretch)</option>
      </Select></label>
      <label className="block text-sm">Múi giờ<Input required value={form.Zone} onChange={e => setForm({ ...form, Zone: e.target.value })} /></label>
      <Checkbox label="Yêu cầu quản trị viên khác duyệt trước khi phát hành" checked={form.Review} onChange={Review => setForm({ ...form, Review })} />
      <p className="text-sm text-ink-3">Cấu hình áp dụng cho toàn bộ Box trong đơn vị. Lưu và phát hành lại kế hoạch để cập nhật thiết bị.</p>
    </>}
    {section === 'download' && <>
      <div className="grid gap-4 md:grid-cols-2"><label>Bắt đầu khung tải<Input type="time" value={form.From} onChange={e => setForm({ ...form, From: e.target.value })} /></label>
        <label>Kết thúc khung tải<Input type="time" value={form.To} onChange={e => setForm({ ...form, To: e.target.value })} /></label></div>
      <Button type="button" onClick={() => setForm({ ...form, From: '', To: '' })}>Cho phép tải cả ngày</Button>
      <p className="text-sm text-ink-3">Khung tải lặp lại hằng ngày; để trống cả hai giờ để tải cả ngày.</p>
    </>}
    {section === 'incidents' && <label className="block text-sm">Email nhận cảnh báo<Input type="email" value={form.Email} onChange={e => setForm({ ...form, Email: e.target.value })} /></label>}
    {errors.length > 0 && <Banner tone="warn"><ul>{errors.map(error => <li key={error}>{error}</li>)}</ul></Banner>}
    <Button type="submit" variant="primary" loading={save.isPending} disabled={user?.role === 'OPERATOR' || !!errors.length || !dirty}>Lưu cấu hình</Button>
  </form>;
}

export function BackendSettings({ section }: { section: Section }) {
  const user = useSessionStore(s => s.user), scope = useScope(user);
  const [selected, setSelected] = useState('');
  const units = scope.units.filter(u => scope.visibleUnitIds.has(u.id));
  const unitId = units.find(u => u.id === selected)?.id ?? units[0]?.id;
  const query = useQuery({ queryKey: ['backend-config', unitId], enabled: Boolean(unitId),
    queryFn: ({ signal }) => backendApiRequest<Config>(`/config?unit=${encodeURIComponent(unitId!)}`, { signal }) });
  return <section className="space-y-4">
    <label>Đơn vị<Select value={unitId ?? ''} onChange={e => setSelected(e.target.value)}>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></label>
    {scope.error ? <ErrorState onRetry={scope.refetch} /> : query.isLoading || scope.isLoading ? <Skeleton className="h-40" /> : query.error ? <ErrorState onRetry={() => void query.refetch()} /> : query.data && unitId ?
      <Editor key={`${section}:${unitId}`} config={query.data} unitId={unitId} section={section} /> : <p>Chưa có đơn vị trong phạm vi tài khoản.</p>}
  </section>;
}

export default function BackendSettingsPage() {
  const section = useLocation().pathname === '/download-policy' ? 'download' : 'screen';
  return <Page><PageHeader title={section === 'download' ? 'Chính sách tải nội dung' : 'Cấu hình màn hình'} />
    <Banner tone="info">Thiết lập theo đơn vị đang chọn.</Banner><BackendSettings section={section} /></Page>;
}
