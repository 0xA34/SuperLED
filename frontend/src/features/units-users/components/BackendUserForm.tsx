import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Unit } from '@/shared/types/domain';
import type { DeviceDto } from '@/features/devices/types';
import type { UserAccountDto } from '../types';
import { createUser, updateUser } from '../api';
import { writeStoredSession } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import { Button } from '@/shared/ui/Button';
import { Input, Select, Checkbox } from '@/shared/ui/Field';
import { Banner } from '@/shared/ui/States';
import { toast } from '@/shared/ui/toast-store';

export function BackendUserForm({ current, units, devices, canGrantSuper, close }: {
  current: UserAccountDto | null; units: Unit[]; devices: DeviceDto[]; canGrantSuper: boolean; close: () => void;
}) {
  const activeUser = useSessionStore(s => s.user), qc = useQueryClient(), navigate = useNavigate();
  const [username, setUsername] = useState(current?.username ?? '');
  const [password, setPassword] = useState('');
  const [unitId, setUnitId] = useState(current?.unitId ?? units[0]?.id ?? '');
  const [role, setRole] = useState<UserAccountDto['role']>(current?.role ?? 'OPERATOR');
  const [isActive, setActive] = useState(current?.isActive ?? true);
  const [grantIds, setGrantIds] = useState(current?.scopeGrants.map(g => g.unitId) ?? []);
  const [boxIds, setBoxIds] = useState(current?.assignedDeviceIds ?? []);
  const self = Boolean(current && current.id === activeUser?.id);
  const canEdit = canGrantSuper || current?.role !== 'SUPER_ADMIN';
  const belowOwner = (id: string): boolean => {
    const seen = new Set<string>();
    let node = units.find(u => u.id === id);
    while (node?.parentId && !seen.has(node.id)) {
      if (node.parentId === unitId) return true;
      seen.add(node.id); node = units.find(u => u.id === node!.parentId);
    }
    return false;
  };
  const grantUnits = units.filter(u => belowOwner(u.id));
  const allowedUnits = new Set([unitId, ...grantIds.filter(id => grantUnits.some(u => u.id === id))]);
  const availableDevices = devices.filter(d => !d.isRevoked && allowedUnits.has(d.unitId));
  const passwordBytes = new TextEncoder().encode(password).length;
  const validPassword = current && !password ? true : passwordBytes >= 12 && passwordBytes <= 72;
  const save = useMutation({
    mutationFn: () => {
      const input = { username: username.trim().toLowerCase(), fullName: username.trim(), role, unitId, isActive,
        assignedDeviceIds: boxIds.filter(id => availableDevices.some(d => d.id === id)),
        scopeGrants: grantIds.filter(id => grantUnits.some(u => u.id === id)).map(unitId => ({ unitId, includeDescendants: false })),
        fullUnitAccess: role !== 'OPERATOR', ...(password ? { password } : {}) };
      return current ? updateUser(current.id, input) : createUser({ ...input, password });
    },
    onSuccess: () => {
      if (self) {
        writeStoredSession(null); useSessionStore.getState().logout(); qc.clear();
        toast.ok('Đã lưu tài khoản. Vui lòng đăng nhập lại.'); navigate('/login', { replace: true });
      } else {
        toast.ok('Đã lưu tài khoản'); void qc.invalidateQueries({ queryKey: ['users'] }); void qc.invalidateQueries({ queryKey: ['audit'] }); close();
      }
    },
    onError: (e: Error) => toast.error('Không lưu được tài khoản', e.message),
  });
  return <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (canEdit && validPassword && username.trim() && unitId) save.mutate(); }}>
    <label className="block">Tên đăng nhập<Input required value={username} onChange={e => setUsername(e.target.value)} autoComplete="off" /></label>
    <label className="block">{current ? 'Mật khẩu mới (để trống để giữ nguyên)' : 'Mật khẩu'}<Input type="password" autoComplete="new-password" required={!current} value={password} onChange={e => setPassword(e.target.value)} /></label>
    <p className="text-xs text-ink-3">Mật khẩu dài 12–72 byte; ký tự tiếng Việt có thể dùng nhiều byte.</p>
    {!validPassword && password && <p role="alert" className="text-xs text-danger-fg">Mật khẩu cần đủ 12–72 byte.</p>}
    <label className="block">Đơn vị sở hữu<Select value={unitId} disabled={!!current} onChange={e => { setUnitId(e.target.value); setGrantIds([]); setBoxIds([]); }}>
      {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
    </Select></label>
    <label className="block">Vai trò<Select value={role} disabled={self || !canEdit} onChange={e => setRole(e.target.value as typeof role)}>
      {(canGrantSuper || current?.role === 'SUPER_ADMIN' ? ['SUPER_ADMIN', 'UNIT_ADMIN', 'OPERATOR'] : ['UNIT_ADMIN', 'OPERATOR']).map(r => <option key={r} value={r}>{{ SUPER_ADMIN: 'Super Admin', UNIT_ADMIN: 'Quản trị đơn vị', OPERATOR: 'Vận hành' }[r]}</option>)}
    </Select></label>
    <Checkbox label="Tài khoản hoạt động" checked={isActive} disabled={self} onChange={setActive} />
    <fieldset className="space-y-2"><legend>Đơn vị con được cấp quyền</legend>
      {grantUnits.map(u => <Checkbox key={u.id} label={u.name} checked={grantIds.includes(u.id)} onChange={checked => {
        setGrantIds(checked ? [...grantIds, u.id] : grantIds.filter(id => id !== u.id));
        if (!checked) setBoxIds(ids => ids.filter(id => devices.find(d => d.id === id)?.unitId !== u.id));
      }} />)}
      {!grantUnits.length && <p className="text-xs text-ink-3">Không có đơn vị con trong phạm vi được quản lý.</p>}
    </fieldset>
    {role === 'OPERATOR' && <fieldset className="space-y-2"><legend>Thiết bị được giao cho tài khoản vận hành</legend>
      {availableDevices.map(d => <Checkbox key={d.id} label={d.name} checked={boxIds.includes(d.id)} onChange={checked => setBoxIds(checked ? [...boxIds, d.id] : boxIds.filter(id => id !== d.id))} />)}
    </fieldset>}
    {self && <Banner tone="info">Lưu thay đổi tài khoản đang dùng sẽ yêu cầu đăng nhập lại.</Banner>}
    <Button type="submit" variant="primary" disabled={!canEdit || !username.trim() || !unitId || !validPassword} loading={save.isPending}>Lưu tài khoản</Button>
  </form>;
}
