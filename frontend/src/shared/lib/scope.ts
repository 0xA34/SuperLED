/**
 * Phạm vi đơn vị (mục 2.2, BE-04/05, NT-06).
 * - Super Admin: toàn cây.
 * - Unit Admin: đơn vị mình + các đơn vị con được cấp rõ ràng (includeDescendants).
 * - Operator: đơn vị được cấp (scopeGrants) + thiết bị được giao (assignedDeviceIds).
 * Hàm thuần, không phụ thuộc React → dùng chung cho guard, lọc dữ liệu, kiểm tra thao tác.
 */
import type { AuthUser } from '@/shared/auth/permissions';
import type { Unit } from '@/shared/types/domain';

export function getDescendantIds(unitId: string, units: readonly Unit[]): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const u of units) {
    if (!u.parentId) continue;
    const list = childrenByParent.get(u.parentId) ?? [];
    list.push(u.id);
    childrenByParent.set(u.parentId, list);
  }
  const out: string[] = [];
  const stack = [...(childrenByParent.get(unitId) ?? [])];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    stack.push(...(childrenByParent.get(id) ?? []));
  }
  return out;
}

/** Tập đơn vị mà tài khoản được phép ĐỌC dữ liệu. */
export function readableUnitIds(user: AuthUser, units: readonly Unit[]): Set<string> {
  if (user.role === 'SUPER_ADMIN') return new Set(units.map((u) => u.id));
  const ids = new Set<string>();
  const addWithTree = (unitId: string, includeDescendants: boolean): void => {
    ids.add(unitId);
    if (includeDescendants) {
      for (const d of getDescendantIds(unitId, units)) ids.add(d);
    }
  };
  addWithTree(user.unitId, false);
  for (const grant of user.scopeGrants) addWithTree(grant.unitId, grant.includeDescendants);
  return ids;
}

/**
 * Tập đơn vị mà tài khoản được phép GHI (tạo/sửa media, playlist, lịch...).
 * Unit Admin ghi được ở đơn vị con khi được cấp quyền; dữ liệu mới thuộc đơn vị con đã chọn (2.2).
 * Operator ghi trong đơn vị được cấp (grant không gồm con ngầm định → cần grant rõ).
 */
export function writableUnitIds(user: AuthUser, units: readonly Unit[]): Set<string> {
  if (user.role === 'SUPER_ADMIN') return new Set(units.map((u) => u.id));
  const ids = new Set<string>([user.unitId]);
  for (const grant of user.scopeGrants) {
    ids.add(grant.unitId);
    if (grant.includeDescendants) {
      for (const d of getDescendantIds(grant.unitId, units)) ids.add(d);
    }
  }
  return ids;
}

export interface ScopeNode {
  unit: Unit;
  depth: number;
  children: ScopeNode[];
  readable: boolean;
  writable: boolean;
}

/** Dựng cây đơn vị trong phạm vi tài khoản (giữ tổ tiên để ngữ cảnh cây rõ ràng). */
export function buildScopeTree(user: AuthUser, units: readonly Unit[]): ScopeNode[] {
  const readable = readableUnitIds(user, units);
  const writable = writableUnitIds(user, units);
  const byParent = new Map<string | null, Unit[]>();
  for (const u of units) {
    const k = u.parentId;
    const list = byParent.get(k) ?? [];
    list.push(u);
    byParent.set(k, list);
  }
  const build = (unit: Unit, depth: number): ScopeNode => ({
    unit,
    depth,
    readable: readable.has(unit.id),
    writable: writable.has(unit.id),
    children: (byParent.get(unit.id) ?? [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      .map((c) => build(c, depth + 1)),
  });
  return (byParent.get(null) ?? [])
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    .map((r) => build(r, 0));
}

/** Gộp danh sách phẳng từ node gốc (chỉ node readable). */
export function nodeToOptions(node: ScopeNode, includeAncestors = false): ScopeNode[] {
  const out: ScopeNode[] = [];
  const walk = (n: ScopeNode): void => {
    if (n.readable || includeAncestors) out.push(n);
    for (const c of n.children) {
      if (c.readable) walk(c);
    }
  };
  walk(node);
  return out;
}

export function findScopeNode(nodes: readonly ScopeNode[], unitId: string): ScopeNode | null {
  for (const n of nodes) {
    if (n.unit.id === unitId) return n;
    const found = findScopeNode(n.children, unitId);
    if (found) return found;
  }
  return null;
}

/** Tập hợp unitId của node + toàn bộ con cháu (dùng khi chọn phạm vi ở bộ chọn phía trên). */
export function scopeSelectionIds(scopeId: string, scopeTree: readonly ScopeNode[]): string[] {
  const node = findScopeNode(scopeTree, scopeId);
  if (!node) return [];
  const out: string[] = [];
  const walk = (n: ScopeNode): void => {
    out.push(n.unit.id);
    for (const c of n.children) walk(c);
  };
  walk(node);
  return out;
}

/** Đường dẫn tên đơn vị từ gốc → node, ví dụ "Tổng công ty / Miền Nam / Sân bay TSN". */
export function unitPathLabel(unitId: string, units: readonly Unit[]): string {
  const byId = new Map(units.map((u) => [u.id, u]));
  const names: string[] = [];
  let cur: Unit | undefined = byId.get(unitId);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    names.unshift(cur.name);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return names.join(' / ');
}

/** Di chuyển node cha có tạo chu trình không (BE-04)? Trả về true nếu unitId là tổ tiên của targetParentId. */
export function wouldCreateCycle(unitId: string, newParentId: string | null, units: readonly Unit[]): boolean {
  if (!newParentId) return false;
  if (newParentId === unitId) return true;
  return getDescendantIds(unitId, units).includes(newParentId);
}
