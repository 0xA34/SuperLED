import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { Button } from '@/shared/ui/Button';
import { Drawer } from '@/shared/ui/Drawer';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { Field, Input, Select } from '@/shared/ui/Field';
import { Banner, EmptyState, ErrorState, SkeletonText } from '@/shared/ui/States';
import { IconPencil, IconPlus, IconTrash } from '@/shared/ui/icons/actions';
import { IconCalendarClock, IconNetwork } from '@/shared/ui/icons/nav';
import { toast } from '@/shared/ui/toast-store';
import { useGroupMutation, useScreenGroups, type ScreenGroup } from '../groups';
import type { DeviceDto } from '../types';

type Props = { devices: DeviceDto[] };
const normalize = (s: string) => s.trim().toLocaleLowerCase('vi');

export function ScreenGroups({ devices }: Props) {
  const user = useSessionStore(s => s.user);
  const scope = useScope(user);
  const units = scope.units.filter(u => scope.visibleUnitIds.has(u.id));
  const [selected, selectUnit] = useState('');
  const unit = units.find(u => u.id === selected) ?? units.find(u => u.id === scope.currentUnitId) ?? units[0];
  if (scope.isLoading) return <SkeletonText />;
  if (scope.error) return <ErrorState onRetry={scope.refetch} />;
  if (!unit) return <EmptyState title="Chưa có đơn vị trong phạm vi quản lý" />;
  return (
    <GroupList key={unit.id} unit={unit.id} canManage={user?.role === 'SUPER_ADMIN' || user?.role === 'UNIT_ADMIN'}
      devices={devices.filter(d => d.unitId === unit.id && !d.isRevoked)}
      picker={<Select aria-label="Đơn vị quản lý nhóm" value={unit.id} onChange={e => selectUnit(e.target.value)}>
        {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
      </Select>} />
  );
}

function GroupList({ devices, unit, canManage, picker }: Props & {
  unit: string; canManage: boolean; picker: React.ReactNode;
}) {
  const navigate = useNavigate();
  const groups = useScreenGroups(unit);
  const [search, setSearch] = useState('');
  const [editing, edit] = useState<ScreenGroup | null>(null);
  const [deleting, remove] = useState<ScreenGroup | null>(null);
  const mutation = useGroupMutation();
  const deviceById = new Map(devices.map(d => [d.id, d]));
  const term = normalize(search);
  const shown = (groups.data ?? []).filter(g => normalize(g.name).includes(term) ||
    g.boxes.some(id => normalize(deviceById.get(id)?.name ?? '').includes(term)));
  const newGroup = () => edit({ id: '', unit, rev: 0, name: '', boxes: [] });
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-full sm:w-56">{picker}</div>
      <div className="min-w-44 flex-1 sm:max-w-sm">
        <Input aria-label="Tìm nhóm hoặc màn hình" placeholder="Tìm nhóm hoặc màn hình…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {canManage && <Button className="ml-auto" variant="primary" iconLeft={<IconPlus width={15} height={15} />} onClick={newGroup}>Tạo nhóm</Button>}
    </div>
    {groups.isLoading ? <SkeletonText /> : groups.isError ? <ErrorState error={groups.error} onRetry={() => void groups.refetch()} /> :
      shown.length === 0 ? <div className="panel"><EmptyState icon={<IconNetwork />} title={term ? 'Không tìm thấy nhóm phù hợp' : 'Chưa có nhóm màn hình'}
        description={term ? 'Thử tìm theo tên nhóm hoặc tên một Box.' : canManage ? 'Gom các màn hình cùng đơn vị để đặt một lịch phát chung.' : 'Bạn chỉ thấy nhóm có tất cả màn hình được giao cho mình.'}
        action={term ? <Button onClick={() => setSearch('')}>Xóa tìm kiếm</Button> : undefined} /></div> :
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {shown.map(g => {
            const online = g.boxes.filter(id => deviceById.get(id)?.isOnline).length;
            return <article className="panel flex min-w-0 flex-col" key={g.id}>
              <div className="flex items-start gap-3 p-4">
                <span className="rounded-lg bg-accent-soft p-2 text-accent-text"><IconNetwork width={20} height={20} /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-sm font-semibold text-ink">{g.name}</h3>
                  <p className="mt-1 text-xs text-ink-3">{g.boxes.length} màn hình · <span className="text-ok-fg">{online} trực tuyến</span> · {g.boxes.length - online} ngoại tuyến</p>
                </div>
              </div>
              <ul className="mx-4 mb-3 max-h-44 flex-1 divide-y divide-line overflow-auto">
                {g.boxes.length === 0 && <li className="py-3 text-xs text-ink-3">Thêm màn hình để có thể lập lịch.</li>}
                {g.boxes.map(id => {
                  const d = deviceById.get(id);
                  return <li key={id} className="flex items-center gap-2 py-2 text-xs">
                    <span className={d?.isOnline ? 'text-ok-fg' : 'text-ink-3'} aria-label={d?.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}>●</span>
                    <span className="min-w-0 flex-1 truncate">{d?.name ?? id}</span>
                    <span className="font-mono text-2xs text-ink-3">{d?.ipAddress || id.slice(-8)}</span>
                  </li>;
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-3">
                <Button size="sm" variant="accent-outline" disabled={!g.boxes.length} iconLeft={<IconCalendarClock width={14} height={14} />}
                  onClick={() => navigate('/schedules?' + new URLSearchParams({ group: g.id, unit: g.unit }))}>Lập lịch</Button>
                {canManage && <>
                  <Button size="sm" className="ml-auto" variant="ghost" iconLeft={<IconPencil width={13} height={13} />} onClick={() => edit(g)}>Sửa</Button>
                  <Button size="sm" variant="ghost" className="text-danger-fg" iconLeft={<IconTrash width={13} height={13} />}
                    onClick={() => { mutation.reset(); remove(g); }}>Xóa</Button>
                </>}
              </div>
            </article>;
          })}
        </div>}
    {editing && <GroupEditor group={editing} devices={devices} onClose={() => edit(null)} />}
    <ConfirmDialog open={!!deleting} title={`Xóa nhóm “${deleting?.name ?? ''}”?`}
      description="Các Box vẫn thuộc đơn vị. Lịch đã phát hành giữ nguyên cho đến lần phát hành tiếp theo."
      loading={mutation.isPending} confirmLabel="Xóa nhóm" onOpenChange={open => { if (!open) remove(null); }}
      onConfirm={() => deleting && mutation.mutate({ action: 'delete', group: deleting }, {
        onSuccess: () => { remove(null); toast.ok('Đã xóa nhóm màn hình'); },
      })}>
      {mutation.error && <p role="alert" className="text-sm text-danger-fg">{mutation.error.message}</p>}
    </ConfirmDialog>
  </div>;
}

function GroupEditor({ group, devices, onClose }: Props & { group: ScreenGroup; onClose: () => void }) {
  const [name, setName] = useState(group.name);
  const [query, setQuery] = useState('');
  const [boxes, setBoxes] = useState(new Set(group.boxes));
  const mutation = useGroupMutation();
  const matches = devices.filter(d => normalize([d.name, d.ipAddress, d.hardwareId, d.id].join(' ')).includes(normalize(query)));
  const all = matches.length > 0 && matches.every(d => boxes.has(d.id));
  const toggle = (ids: string[], checked: boolean) => {
    const next = new Set(boxes);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    setBoxes(next);
  };
  const save = () => mutation.mutate({ action: 'save', group: { ...group, name, boxes: [...boxes] } }, {
    onSuccess: () => {
      toast.ok(group.id ? 'Đã cập nhật nhóm màn hình' : 'Đã tạo nhóm màn hình');
      onClose();
    },
  });
  return <Drawer open onOpenChange={open => { if (!open && !mutation.isPending) onClose(); }}
    title={group.id ? 'Chỉnh sửa nhóm màn hình' : 'Tạo nhóm màn hình'}
    subtitle="Một màn hình có thể tham gia nhiều nhóm trong cùng đơn vị."
    footer={<><Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>Hủy</Button>
      <Button variant="primary" onClick={save} loading={mutation.isPending} disabled={!name.trim()}>{group.id ? 'Lưu thay đổi' : 'Tạo nhóm'}</Button></>}>
    <div className="space-y-4">
      <Field label="Tên nhóm" htmlFor="group-name" required>
        <Input id="group-name" autoFocus placeholder="Ví dụ: Sảnh tầng 1" maxLength={100} value={name} onChange={e => setName(e.target.value)} />
      </Field>
      <Field label="Màn hình trong nhóm" htmlFor="group-query" aside={`Đã chọn ${boxes.size} / ${devices.length}`}>
        <Input id="group-query" placeholder="Tìm tên Box, địa chỉ IP hoặc mã thiết bị…" value={query} onChange={e => setQuery(e.target.value)} />
      </Field>
      {!matches.length ? <EmptyState compact title={query ? 'Không tìm thấy màn hình' : 'Chưa có Box nào để chọn'} /> :
        <div className="divide-y divide-line rounded-lg border border-line">
          <label className="flex cursor-pointer items-center gap-3 bg-surface-2 px-3 py-2 text-xs font-medium">
            <input type="checkbox" checked={all} onChange={e => toggle(matches.map(d => d.id), e.target.checked)} />
            Chọn tất cả {matches.length} màn hình đang hiển thị
          </label>
          {matches.map(d => <label key={d.id} className="flex cursor-pointer items-center gap-3 px-3 py-3 hover:bg-surface-2">
            <input type="checkbox" checked={boxes.has(d.id)} onChange={e => toggle([d.id], e.target.checked)} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm">{d.name}</span>
              <span className="block truncate font-mono text-2xs text-ink-3">{d.ipAddress || d.hardwareId || d.id}</span></span>
            <span className={d.isOnline ? 'text-xs text-ok-fg' : 'text-xs text-ink-3'}>{d.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
          </label>)}
        </div>}
      {group.id && <Banner tone="info">Nếu lịch nháp đang dùng nhóm này, thay đổi sẽ hủy lần duyệt cũ. Lịch đang phát chỉ thay đổi sau khi phát hành lại.</Banner>}
      {mutation.error && <p role="alert" className="text-sm text-danger-fg">{mutation.error.message}</p>}
    </div>
  </Drawer>;
}
