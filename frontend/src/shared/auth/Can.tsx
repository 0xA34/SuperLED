import type { ReactNode } from 'react';
import type { Permission } from './permissions';
import { usePermission } from './usePermission';

/**
 * `<Can permission="media.delete">...<Fallback/></Can>`
 * - Mặc định: ẩn hoàn toàn nếu không có quyền.
 * - `mode="disable"`: hiển thị nhưng vô hiệu hóa — bọc trong span có tooltip giải thích lý do.
 */
export function Can({
  permission,
  children,
  fallback = null,
  mode = 'hide',
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
  mode?: 'hide' | 'disable';
}) {
  const { allowed, reason } = usePermission(permission);
  if (allowed) return <>{children}</>;
  if (mode === 'disable') {
    return (
      <span
        className="inline-flex cursor-not-allowed opacity-45 [&_*]:pointer-events-none"
        title={reason}
        aria-label={reason}
        tabIndex={0}
        data-locked-reason={reason}
      >
        {children}
      </span>
    );
  }
  return <>{fallback}</>;
}
