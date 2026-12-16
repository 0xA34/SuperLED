/**
 * MA TRẬN PHÂN QUYỀN — nguồn duy nhất (SRS mục 2.2, FE-05, BE-05, NT-06).
 * Không rải điều kiện `role === ...` trong component: mọi nơi dùng `hasPermission` / `<Can>` / `usePermission`.
 *
 * Vai trò:
 *  - SUPER_ADMIN: toàn hệ thống, cây đơn vị, tài khoản, cấu hình, thiết bị.
 *  - UNIT_ADMIN : người dùng, thiết bị, media, lịch trong đơn vị mình; đơn vị con chỉ khi được cấp rõ.
 *  - OPERATOR   : tải media, biên tập playlist, lập lịch trong đơn vị được cấp; chỉ gán lịch cho thiết bị được giao.
 *
 * Ràng buộc động (kiểm tra phạm vi, người duyệt ≠ người soạn) nằm ở các hàm `can*` cùng file này
 * hoặc `scope.ts`, KHÔNG nằm trong bảng bên dưới.
 */

export type Role = 'SUPER_ADMIN' | 'UNIT_ADMIN' | 'OPERATOR';

export const ROLE_ORDER: readonly Role[] = ['SUPER_ADMIN', 'UNIT_ADMIN', 'OPERATOR'];

export type Permission =
  | 'dashboard.view'
  | 'devices.view'
  | 'devices.pair' // FE-02 / BE-06: ghép Box bằng mã
  | 'devices.edit' // đổi tên, gán/chuyển đơn vị
  | 'devices.revoke' // thu hồi thiết bị
  | 'media.view'
  | 'media.upload' // FE-03 / BE-07
  | 'media.edit' // sửa thẻ/thư mục, đặt hạn hiệu lực (VH-04)
  | 'media.delete'
  | 'playlists.view'
  | 'playlists.manage' // BE-09
  | 'schedules.view' // FE-04
  | 'schedules.manage'
  | 'schedules.assignUnit' // gán lịch cho cả đơn vị — còn cần quyền toàn phạm vi (scope.ts)
  | 'releases.view' // VH-06
  | 'releases.publish'
  | 'releases.approve' // còn cần người duyệt ≠ người soạn (canApprove)
  | 'announcements.view' // VH-05
  | 'announcements.manage'
  | 'screenconfig.view' // mục 3.3
  | 'screenconfig.manage'
  | 'incidents.view' // VH-01
  | 'incidents.manage' // cấu hình người nhận, ngưỡng
  | 'simulator.view' // VH-02
  | 'reports.view' // VH-03
  | 'downloadpolicy.view' // VH-07
  | 'downloadpolicy.manage'
  | 'units.view' // FE-05 (trang Đơn vị & người dùng)
  | 'units.manage' // thêm/sửa/xóa/di chuyển đơn vị
  | 'users.view' // FE-05
  | 'users.manage' // tạo, khóa/mở, gán phạm vi
  | 'audit.view' // BE-10
  | 'settings.flags'; // bật/tắt tính năng theo đơn vị

const ALL: readonly Role[] = ROLE_ORDER;

export const PERMISSION_MATRIX: Record<Permission, readonly Role[]> = {
  'dashboard.view': ALL,
  'devices.view': ALL,
  'devices.pair': ['SUPER_ADMIN', 'UNIT_ADMIN'], // 2.1 Bước 2: "Quản trị viên ... nhập mã"
  'devices.edit': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'devices.revoke': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'media.view': ALL,
  'media.upload': ALL, // Operator: "Tải media" (mục 2.2)
  'media.edit': ALL,
  'media.delete': ['SUPER_ADMIN', 'UNIT_ADMIN'], // thao tác phá hủy, có ghi nhật ký BE-10
  'playlists.view': ALL,
  'playlists.manage': ALL, // Operator: "biên tập playlist"
  'schedules.view': ALL,
  'schedules.manage': ALL, // Operator: "lập lịch trong đơn vị được cấp"
  'schedules.assignUnit': ALL, // nhưng Operator cần thêm cờ quyền toàn phạm vi (xem canAssignUnitSchedule)
  'releases.view': ALL,
  'releases.publish': ALL, // đơn vị không bật duyệt: người vận hành phát hành sau bước xem lại (VH-06)
  'releases.approve': ['SUPER_ADMIN', 'UNIT_ADMIN'], // người duyệt độc lập, ≠ người soạn
  'announcements.view': ALL,
  'announcements.manage': ALL, // VH-05: "Người có quyền chọn màn hình ..." — phạm vi theo quyền thiết bị
  'screenconfig.view': ALL,
  'screenconfig.manage': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'incidents.view': ALL,
  'incidents.manage': ['SUPER_ADMIN', 'UNIT_ADMIN'], // VH-01: "Unit Admin chọn người phụ trách ..."
  'simulator.view': ALL,
  'reports.view': ALL,
  'downloadpolicy.view': ALL,
  'downloadpolicy.manage': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'units.view': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'units.manage': ['SUPER_ADMIN'], // 2.2: cây đơn vị thuộc Super Admin; Unit Admin chỉ xem
  'users.view': ['SUPER_ADMIN', 'UNIT_ADMIN'], // Operator: "Không thấy mục quản trị tài khoản"
  'users.manage': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'audit.view': ['SUPER_ADMIN', 'UNIT_ADMIN'],
  'settings.flags': ['SUPER_ADMIN'], // cấu hình tính năng theo đơn vị
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return PERMISSION_MATRIX[permission].includes(role);
}

/** Khóa i18n giải thích lý do bị khóa — hiển thị trong tooltip cạnh nút vô hiệu hóa. */
export const PERMISSION_DENIED_REASON: Partial<Record<Permission, string>> = {
  'devices.pair': 'perm.reason.devicesPair',
  'devices.edit': 'perm.reason.adminOnly',
  'devices.revoke': 'perm.reason.devicesRevoke',
  'media.delete': 'perm.reason.mediaDelete',
  'schedules.assignUnit': 'perm.reason.assignUnit',
  'releases.approve': 'perm.reason.releasesApprove',
  'screenconfig.manage': 'perm.reason.adminOnly',
  'incidents.manage': 'perm.reason.incidentsManage',
  'units.view': 'perm.reason.unitsView',
  'units.manage': 'perm.reason.unitsManage',
  'users.view': 'perm.reason.usersView',
  'users.manage': 'perm.reason.usersManage',
  'audit.view': 'perm.reason.auditView',
  'settings.flags': 'perm.reason.settingsFlags',
  'downloadpolicy.manage': 'perm.reason.adminOnly',
};

export function permissionDeniedReasonKey(permission: Permission): string {
  return PERMISSION_DENIED_REASON[permission] ?? 'perm.reason.generic';
}

/* ------------------------------------------------------------------ */
/* Kiểm tra động (phạm vi, người duyệt) — vẫn gom một chỗ tại đây     */
/* ------------------------------------------------------------------ */

export interface ScopeGrant {
  unitId: string;
  /** Cấp cho cả cây con bên dưới đơn vị này. */
  includeDescendants: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  /** Đơn vị gốc của tài khoản (users.unit_id). */
  unitId: string;
  isActive: boolean;
  /** Phạm vi đơn vị con được cấp rõ ràng (BE-05). Bỏ trống = chỉ đơn vị mình. */
  scopeGrants: ScopeGrant[];
  /** Thiết bị được giao (Operator) — BE-05. */
  assignedDeviceIds: string[];
  /**
   * Quyền trên toàn bộ phạm vi đơn vị được cấp (áp dụng cho Operator —
   * "Gán lịch cho cả đơn vị đòi hỏi quyền trên toàn bộ phạm vi đó", mục 2.2).
   */
  fullUnitAccess: boolean;
}

export interface DeviceLite {
  id: string;
  unitId: string;
}

export interface UnitLite {
  id: string;
  parentId: string | null;
}

/** Operator chỉ được gán lịch riêng cho thiết bị được giao (mục 2.2). */
export function canTargetDevice(user: AuthUser, deviceId: string): boolean {
  if (user.role !== 'OPERATOR') return true;
  return user.assignedDeviceIds.includes(deviceId);
}

/**
 * Gán lịch cho cả đơn vị: cần quyền `schedules.assignUnit` VÀ quyền trên toàn phạm vi
 * (Super/Unit Admin: toàn bộ đơn vị trong phạm vi; Operator: cờ fullUnitAccess).
 */
export function canAssignUnitSchedule(user: AuthUser, _unitId: string, inScope: boolean): boolean {
  if (!hasPermission(user.role, 'schedules.assignUnit')) return false;
  if (!inScope) return false;
  if (user.role === 'OPERATOR') return user.fullUnitAccess;
  return true;
}

/** VH-06 / NT-12: người duyệt phải độc lập với người soạn. */
export function canApprove(
  user: AuthUser,
  draft: { authorId: string; status: string },
): { allowed: boolean; reasonKey?: string } {
  if (!hasPermission(user.role, 'releases.approve')) return { allowed: false, reasonKey: 'perm.reason.releasesApprove' };
  if (draft.authorId === user.id) return { allowed: false, reasonKey: 'perm.reason.selfApprove' };
  if (draft.status !== 'PENDING_APPROVAL') return { allowed: false, reasonKey: 'perm.reason.notPendingApproval' };
  return { allowed: true };
}

/**
 * Quản trị tài khoản (BE-05): Unit Admin không thể tự cấp Super Admin hoặc mở rộng
 * phạm vi ra ngoài cây được giao. Trả về lý do nếu bị chặn.
 */
export function canGrantRole(
  actor: AuthUser,
  roleToGrant: Role,
  _targetUnitId: string,
  isUnitWithinActorScope: boolean,
): { allowed: boolean; reasonKey?: string } {
  if (!hasPermission(actor.role, 'users.manage')) return { allowed: false, reasonKey: 'perm.reason.usersManage' };
  if (actor.role === 'SUPER_ADMIN') return { allowed: true };
  if (roleToGrant === 'SUPER_ADMIN') return { allowed: false, reasonKey: 'perm.reason.grantSuperAdmin' };
  if (!isUnitWithinActorScope) return { allowed: false, reasonKey: 'perm.reason.grantOutOfScope' };
  return { allowed: true };
}
