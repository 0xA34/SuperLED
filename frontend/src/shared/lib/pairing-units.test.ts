import { describe, expect, it } from 'vitest';
import { buildUnitOptions } from './pairing-units';
import type { AuthUser } from '@/shared/auth/permissions';
import type { Unit } from '@/shared/types/domain';

const f = { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: false, downloadPolicy: false };
const u = (id: string, parentId: string | null, name: string): Unit => ({ id, parentId, name, code: id.toUpperCase(), timezone: 'Asia/Ho_Chi_Minh', features: f, createdAt: '' });
const UNITS: Unit[] = [u('root', null, 'Tổng công ty'), u('a', 'root', 'Cụm A'), u('a1', 'a', 'Đơn vị A1'), u('b', 'root', 'Cụm B')];

const mk = (over: Partial<AuthUser>): AuthUser => ({
  id: 'u', username: 'u', fullName: 'U', role: 'UNIT_ADMIN', unitId: 'a', isActive: true, scopeGrants: [], assignedDeviceIds: [], fullUnitAccess: false, ...over,
});

describe('buildUnitOptions — chỉ đơn vị trong quyền ghi được chọn khi ghép', () => {
  it('Unit Admin: đơn vị mình + đơn vị con được cấp (kèm đường dẫn)', () => {
    const admin = mk({ role: 'UNIT_ADMIN', unitId: 'a', scopeGrants: [{ unitId: 'b', includeDescendants: true }] });
    const opts = buildUnitOptions(admin, UNITS);
    expect(opts.map((o) => o.id).sort()).toEqual(['a', 'b']);
    expect(opts.find((o) => o.id === 'b')?.label).toBe('Tổng công ty / Cụm B');
  });

  it('Unit Admin không thấy đơn vị ngoài cây được cấp', () => {
    const admin = mk({ role: 'UNIT_ADMIN', unitId: 'a' });
    expect(buildUnitOptions(admin, UNITS).map((o) => o.id)).toEqual(['a']);
  });

  it('Super Admin thấy toàn bộ cây', () => {
    const su = mk({ role: 'SUPER_ADMIN', unitId: 'root' });
    expect(buildUnitOptions(su, UNITS).map((o) => o.id).sort()).toEqual(['a', 'a1', 'b', 'root']);
  });

  it('tài khoản null → rỗng', () => {
    expect(buildUnitOptions(null, UNITS)).toEqual([]);
  });
});
