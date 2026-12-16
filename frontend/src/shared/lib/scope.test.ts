import { describe, expect, it } from 'vitest';
import type { AuthUser } from '@/shared/auth/permissions';
import type { Unit } from '@/shared/types/domain';
import {
  buildScopeTree,
  getDescendantIds,
  readableUnitIds,
  unitPathLabel,
  wouldCreateCycle,
  writableUnitIds,
} from './scope';

const baseFeatures = { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: false, downloadPolicy: false };
const unit = (id: string, parentId: string | null): Unit => ({ id, parentId, name: id, code: id.toUpperCase(), timezone: 'Asia/Ho_Chi_Minh', features: baseFeatures, createdAt: '' });

const UNITS: Unit[] = [unit('root', null), unit('a', 'root'), unit('a1', 'a'), unit('a2', 'a'), unit('b', 'root'), unit('b1', 'b')];

const mkUser = (over: Partial<AuthUser>): AuthUser => ({
  id: 'u1',
  username: 'tester',
  fullName: 'Tester',
  role: 'UNIT_ADMIN',
  unitId: 'a',
  isActive: true,
  scopeGrants: [],
  assignedDeviceIds: [],
  fullUnitAccess: false,
  ...over,
});

describe('scope — phạm vi đơn vị (mục 2.2, NT-06)', () => {
  it('Super Admin đọc toàn bộ cây', () => {
    const su = mkUser({ role: 'SUPER_ADMIN', unitId: 'root' });
    expect(readableUnitIds(su, UNITS)).toEqual(new Set(['root', 'a', 'a1', 'a2', 'b', 'b1']));
  });

  it('Unit Admin chỉ đọc đơn vị mình + đơn vị con được cấp rõ', () => {
    const admin = mkUser({ role: 'UNIT_ADMIN', unitId: 'a', scopeGrants: [{ unitId: 'b', includeDescendants: false }] });
    const readable = readableUnitIds(admin, UNITS);
    expect(readable).toEqual(new Set(['a', 'b']));
    // Không thấy con của a (chưa được cấp) và con của b (grant không gồm con)
    expect(readable.has('a1')).toBe(false);
    expect(readable.has('b1')).toBe(false);
  });

  it('Unit Admin thấy cả cây con khi grant includeDescendants', () => {
    const admin = mkUser({ role: 'UNIT_ADMIN', unitId: 'a', scopeGrants: [{ unitId: 'b', includeDescendants: true }] });
    expect(readableUnitIds(admin, UNITS)).toEqual(new Set(['a', 'b', 'b1']));
  });

  it('Operator không tự động thấy cây con — chỉ đơn vị được cấp', () => {
    const op = mkUser({ role: 'OPERATOR', unitId: 'a', assignedDeviceIds: ['d1'] });
    expect(readableUnitIds(op, UNITS)).toEqual(new Set(['a']));
    expect(writableUnitIds(op, UNITS)).toEqual(new Set(['a']));
  });

  it('getDescendantIds trả đúng cây con', () => {
    expect(new Set(getDescendantIds('a', UNITS))).toEqual(new Set(['a1', 'a2']));
    expect(getDescendantIds('b1', UNITS)).toEqual([]);
  });

  it('wouldCreateCycle chặn tạo chu trình (BE-04)', () => {
    expect(wouldCreateCycle('a', 'a1', UNITS)).toBe(true); // đưa a vào dưới con của chính nó
    expect(wouldCreateCycle('a', 'a', UNITS)).toBe(true);
    expect(wouldCreateCycle('a', 'b', UNITS)).toBe(false);
    expect(wouldCreateCycle('a', null, UNITS)).toBe(false);
  });

  it('buildScopeTree dựng cây và đánh dấu quyền đọc/ghi theo node', () => {
    const admin = mkUser({ role: 'UNIT_ADMIN', unitId: 'root', scopeGrants: [{ unitId: 'a', includeDescendants: true }] });
    const tree = buildScopeTree(admin, UNITS);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.unit.id).toBe('root');
    const aNode = tree[0]?.children.find((c) => c.unit.id === 'a');
    expect(aNode?.readable).toBe(true);
    expect(aNode?.children.map((c) => c.unit.id)).toEqual(['a1', 'a2']);
    const bNode = tree[0]?.children.find((c) => c.unit.id === 'b');
    expect(bNode?.readable).toBe(false);
  });

  it('unitPathLabel tạo đường dẫn đầy đủ', () => {
    expect(unitPathLabel('a1', UNITS)).toBe('root / a / a1');
  });
});
