import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSessionStore } from '@/shared/auth/session-store';
import { hasPermission, permissionDeniedReasonKey, type Permission } from '@/shared/auth/permissions';
import { t } from '@/shared/i18n';
import { useScope } from '@/shared/hooks/useUnits';
import { EmptyState, SkeletonText } from '@/shared/ui/States';
import { Button } from '@/shared/ui/Button';
import { IconLock } from '@/shared/ui/icons/actions';
import type { FeatureKey } from '@/shared/types/domain';
import { useNavigate } from 'react-router-dom';

/** Route guard: chưa đăng nhập → về /login (giữ lại đường dẫn để quay lại sau). */
export function RequireAuth() {
  const user = useSessionStore((s) => s.user);
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Cảnh báo không có quyền — hiển thị lý do rõ ràng thay vì màn hình trắng. */
export function ForbiddenPage({ reason }: { reason?: string }) {
  const navigate = useNavigate();
  return (
    <div className="panel mx-auto mt-8 max-w-lg">
      <EmptyState
        icon={<IconLock width={20} height={20} />}
        title={t('common.state.forbiddenTitle')}
        description={reason ?? t('common.state.forbiddenHint')}
        action={
          <Button variant="secondary" size="sm" onClick={() => navigate('/')}>
            {t('common.state.goHome')}
          </Button>
        }
      />
    </div>
  );
}

/** Guard theo quyền: kiểm tra qua ma trận tập trung. Gõ URL trực tiếp vẫn bị chặn. */
export function RequirePermission({ permission, children }: { permission: Permission; children: React.ReactNode }) {
  const user = useSessionStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!hasPermission(user.role, permission)) return <ForbiddenPage reason={t(permissionDeniedReasonKey(permission))} />;
  return <>{children}</>;
}

/** Guard theo cờ tính năng của đơn vị: tính năng tắt thì vào thẳng URL cũng không mở được. */
export function RequireFeature({ feature, children }: { feature: FeatureKey; children: React.ReactNode }) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  if (scope.isLoading) return <SkeletonText lines={4} />;
  if (!scope.features[feature]) {
    return <ForbiddenPage reason={t('scope.featuresOff')} />;
  }
  return <>{children}</>;
}

/** Guard tổ hợp: quyền + (tùy chọn) cờ tính năng. */
export function Guarded({ permission, feature, children }: { permission: Permission; feature?: FeatureKey; children: React.ReactNode }) {
  return (
    <RequirePermission permission={permission}>
      {feature ? <RequireFeature feature={feature}>{children}</RequireFeature> : children}
    </RequirePermission>
  );
}
