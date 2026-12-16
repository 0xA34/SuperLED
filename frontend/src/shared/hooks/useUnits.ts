import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { useSessionStore } from '@/shared/auth/session-store';
import type { Unit } from '@/shared/types/domain';
import {
  buildScopeTree,
  findScopeNode,
  readableUnitIds,
  scopeSelectionIds,
  type ScopeNode,
} from '@/shared/lib/scope';
import type { AuthUser } from '@/shared/auth/permissions';
import { useCallback, useMemo } from 'react';

const unitSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  name: z.string(),
  code: z.string(),
  timezone: z.string(),
  features: z.object({
    reports: z.boolean(),
    contentExpiry: z.boolean(),
    announcements: z.boolean(),
    approvalWorkflow: z.boolean(),
    downloadPolicy: z.boolean(),
  }),
  createdAt: z.string(),
});
const unitsResponseSchema = z.object({ units: z.array(unitSchema) });

export const unitsQueryKey = ['units'] as const;

export function useUnitsQuery() {
  return useQuery({
    queryKey: unitsQueryKey,
    queryFn: async () => {
      const data = await api.get<unknown>('/units');
      return unitsResponseSchema.parse(data).units as Unit[];
    },
    staleTime: 60_000,
  });
}

export interface ScopeContext {
  units: Unit[];
  scopeTree: ScopeNode[];
  /** Node đang chọn ở ScopePicker; null = theo tài khoản (toàn bộ phạm vi đọc). */
  scopeNode: ScopeNode | null;
  /** Tập unitId hiển thị theo phạm vi đã chọn ở thanh trên cùng. */
  visibleUnitIds: Set<string>;
  /** Tập unitId tài khoản được ghi (dùng khi tạo mới). */
  writableUnitIds: Set<string>;
  scopeLabel: string;
  /** Đơn vị đang chọn (dùng cho việc tạo mới: "dữ liệu mới thuộc đơn vị con đã chọn"). */
  currentUnitId: string | null;
  timezone: string;
  features: Unit['features'];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
}

/** Ngữ cảnh phạm vi dùng chung: mọi danh sách lọc theo `visibleUnitIds`. */
export function useScope(user: AuthUser | null): ScopeContext {
  const scopeUnitId = useSessionStore((s) => s.scopeUnitId);
  const query = useUnitsQuery();
  const units = useMemo(() => query.data ?? [], [query.data]);
  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  return useMemo(() => {
    const empty = {
      units: [],
      scopeTree: [],
      scopeNode: null,
      visibleUnitIds: new Set<string>(),
      writableUnitIds: new Set<string>(),
      scopeLabel: '',
      currentUnitId: null,
      timezone: 'Asia/Ho_Chi_Minh',
      features: { reports: false, contentExpiry: false, announcements: false, approvalWorkflow: false, downloadPolicy: false },
      isLoading: query.isLoading,
      error: query.error,
      refetch,
    } satisfies ScopeContext;
    if (!user || units.length === 0) return empty;

    const scopeTree = buildScopeTree(user, units);
    const scopeNode = scopeUnitId ? findScopeNode(scopeTree, scopeUnitId) : null;
    const readable = readableUnitIds(user, units);
    let visible: Set<string>;
    if (scopeNode) {
      visible = new Set(scopeSelectionIds(scopeNode.unit.id, scopeTree).filter((id) => readable.has(id)));
    } else {
      visible = readable;
    }
    const writable = readable; // kiểm tra ghi chi tiết ở action; UI chọn đơn vị theo phạm vi đọc/ghi
    const currentUnitId = scopeNode?.unit.id ?? (user.role === 'SUPER_ADMIN' ? null : user.unitId);
    const currentUnit = currentUnitId ? units.find((u) => u.id === currentUnitId) : undefined;

    // Cờ tính năng hiển thị theo đơn vị đang chọn; khi xem toàn hệ thống → tổng hợp bật nếu có bất kỳ
    // đơn vị nào trong phạm vi bật (để menu không mất mục khi Super Admin xem toàn hệ thống).
    let features: Unit['features'];
    if (currentUnit) {
      features = { ...currentUnit.features };
    } else {
      const inScope = units.filter((u) => visible.has(u.id));
      features = {
        reports: inScope.some((u) => u.features.reports),
        contentExpiry: inScope.some((u) => u.features.contentExpiry),
        announcements: inScope.some((u) => u.features.announcements),
        approvalWorkflow: inScope.some((u) => u.features.approvalWorkflow),
        downloadPolicy: inScope.some((u) => u.features.downloadPolicy),
      };
    }

    let scopeLabel: string;
    if (scopeNode) scopeLabel = scopeNode.unit.name;
    else if (user.role === 'SUPER_ADMIN') scopeLabel = 'Toàn hệ thống';
    else scopeLabel = currentUnit?.name ?? '';

    return {
      units,
      scopeTree,
      scopeNode,
      visibleUnitIds: visible,
      writableUnitIds: writable,
      scopeLabel,
      currentUnitId,
      timezone: currentUnit?.timezone ?? 'Asia/Ho_Chi_Minh',
      features,
      isLoading: query.isLoading,
      error: query.error,
      refetch,
    } satisfies ScopeContext;
  }, [user, units, scopeUnitId, query.isLoading, query.error, refetch]);
}

/** Cờ tính năng của đơn vị hiện đang chọn (dùng để ẩn menu/tính năng — SRS 1.2). */
export function useFeatureFlag(flag: keyof Unit['features']): boolean {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  return scope.features[flag];
}
