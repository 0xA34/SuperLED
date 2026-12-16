/**
 * Danh sách đơn vị được phép chọn khi ghép thiết bị (mục 2.1 Bước 2, mục 2.2).
 * Chỉ gồm đơn vị tài khoản được GHI (Super Admin: tất cả; Unit Admin: đơn vị mình + đơn vị con được cấp;
 * Operator: đơn vị được cấp — nhưng Operator không có quyền ghép theo ma trận quyền).
 * Hàm thuần → unit test.
 */
import type { AuthUser } from '@/shared/auth/permissions';
import type { Unit } from '@/shared/types/domain';
import { writableUnitIds, unitPathLabel } from './scope';

export interface UnitOption {
  id: string;
  label: string;
  depth: number;
}

export function buildUnitOptions(user: AuthUser | null, units: readonly Unit[]): UnitOption[] {
  if (!user) return [];
  const writable = writableUnitIds(user, units);
  const byId = new Map(units.map((u) => [u.id, u]));
  const depthOf = (u: Unit): number => {
    let d = 0;
    let cur: Unit | undefined = u;
    const guard = new Set<string>();
    while (cur?.parentId && !guard.has(cur.id)) {
      guard.add(cur.id);
      cur = byId.get(cur.parentId);
      d += 1;
    }
    return d;
  };
  return units
    .filter((u) => writable.has(u.id))
    .map((u) => ({ id: u.id, label: unitPathLabel(u.id, units), depth: depthOf(u) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}
