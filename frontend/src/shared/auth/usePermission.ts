import { hasPermission, permissionDeniedReasonKey, type Permission } from './permissions';
import { useSessionStore } from './session-store';
import { t } from '@/shared/i18n';

/** Hook kiểm tra quyền của tài khoản hiện tại theo ma trận tập trung. */
export function usePermission(permission: Permission): { allowed: boolean; reason: string } {
  const user = useSessionStore((s) => s.user);
  const allowed = user ? hasPermission(user.role, permission) : false;
  return { allowed, reason: allowed ? '' : t(permissionDeniedReasonKey(permission)) };
}
