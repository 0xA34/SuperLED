import { describe, expect, it } from 'vitest';
import {
  canApprove,
  canAssignUnitSchedule,
  canGrantRole,
  canTargetDevice,
  hasPermission,
  PERMISSION_MATRIX,
  type AuthUser,
  type Permission,
} from './permissions';

const mk = (over: Partial<AuthUser>): AuthUser => ({
  id: 'u1',
  username: 't',
  fullName: 'T',
  role: 'OPERATOR',
  unitId: 'u-a',
  isActive: true,
  scopeGrants: [],
  assignedDeviceIds: ['d1'],
  fullUnitAccess: false,
  ...over,
});

describe('ma trận phân quyền (mục 2.2)', () => {
  it('Operator không có quyền quản trị tài khoản/đơn vị/nhật ký', () => {
    for (const p of ['users.view', 'users.manage', 'units.view', 'units.manage', 'audit.view', 'settings.flags'] as Permission[]) {
      expect(hasPermission('OPERATOR', p)).toBe(false);
    }
  });

  it('Unit Admin xem được người dùng nhưng không quản lý cây đơn vị hay cờ tính năng', () => {
    expect(hasPermission('UNIT_ADMIN', 'users.view')).toBe(true);
    expect(hasPermission('UNIT_ADMIN', 'users.manage')).toBe(true);
    expect(hasPermission('UNIT_ADMIN', 'units.manage')).toBe(false);
    expect(hasPermission('UNIT_ADMIN', 'settings.flags')).toBe(false);
  });

  it('mọi quyền đều có ít nhất một vai trò (không có quyền chết)', () => {
    for (const roles of Object.values(PERMISSION_MATRIX)) {
      expect(roles.length).toBeGreaterThan(0);
    }
  });

  it('Operator không được xóa media; được tải và biên tập', () => {
    expect(hasPermission('OPERATOR', 'media.upload')).toBe(true);
    expect(hasPermission('OPERATOR', 'playlists.manage')).toBe(true);
    expect(hasPermission('OPERATOR', 'media.delete')).toBe(false);
  });
});

describe('kiểm tra động', () => {
  it('Operator chỉ gán lịch cho thiết bị được giao', () => {
    const op = mk({ role: 'OPERATOR', assignedDeviceIds: ['d1'] });
    expect(canTargetDevice(op, 'd1')).toBe(true);
    expect(canTargetDevice(op, 'd2')).toBe(false);
    expect(canTargetDevice(mk({ role: 'UNIT_ADMIN' }), 'd2')).toBe(true);
  });

  it('gán lịch cho cả đơn vị: Operator cần quyền toàn phạm vi', () => {
    const opNo = mk({ role: 'OPERATOR', fullUnitAccess: false });
    const opYes = mk({ role: 'OPERATOR', fullUnitAccess: true });
    expect(canAssignUnitSchedule(opNo, 'u-a', true)).toBe(false);
    expect(canAssignUnitSchedule(opYes, 'u-a', true)).toBe(true);
    expect(canAssignUnitSchedule(opYes, 'u-a', false)).toBe(false);
    expect(canAssignUnitSchedule(mk({ role: 'UNIT_ADMIN' }), 'u-a', true)).toBe(true);
  });

  it('người duyệt phải khác người soạn (VH-06)', () => {
    const admin = mk({ id: 'u-admin', role: 'UNIT_ADMIN' });
    expect(canApprove(admin, { authorId: 'u-other', status: 'PENDING_APPROVAL' }).allowed).toBe(true);
    const self = canApprove(admin, { authorId: 'u-admin', status: 'PENDING_APPROVAL' });
    expect(self.allowed).toBe(false);
    expect(self.reasonKey).toBe('perm.reason.selfApprove');
    expect(canApprove(admin, { authorId: 'u-other', status: 'DRAFT' }).allowed).toBe(false);
    expect(canApprove(mk({ role: 'OPERATOR' }), { authorId: 'u-other', status: 'PENDING_APPROVAL' }).allowed).toBe(false);
  });

  it('Unit Admin không thể cấp Super Admin hoặc mở phạm vi ra ngoài cây (BE-05)', () => {
    const admin = mk({ role: 'UNIT_ADMIN', unitId: 'u-a' });
    expect(canGrantRole(admin, 'SUPER_ADMIN', 'u-a', true)).toMatchObject({ allowed: false, reasonKey: 'perm.reason.grantSuperAdmin' });
    expect(canGrantRole(admin, 'OPERATOR', 'u-b', false)).toMatchObject({ allowed: false, reasonKey: 'perm.reason.grantOutOfScope' });
    expect(canGrantRole(admin, 'OPERATOR', 'u-a1', true)).toEqual({ allowed: true });
    expect(canGrantRole(mk({ role: 'SUPER_ADMIN' }), 'SUPER_ADMIN', 'u-b', true)).toEqual({ allowed: true });
    expect(canGrantRole(mk({ role: 'OPERATOR' }), 'OPERATOR', 'u-a', true).allowed).toBe(false);
  });
});
