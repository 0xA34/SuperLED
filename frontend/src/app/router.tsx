import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { RequireAuth, RequirePermission, RequireFeature, ForbiddenPage } from './guards';
import { useSessionStore } from '@/shared/auth/session-store';
import { CenterSpinner } from '@/shared/ui/CenterSpinner';
import { EmptyState } from '@/shared/ui/States';
import { Button } from '@/shared/ui/Button';
import { t } from '@/shared/i18n';
import { useNavigate } from 'react-router-dom';

/** Các trang được nạp lười theo feature (code-splitting). */
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const DashboardPage = lazy(() => import('@/features/dashboard/pages/DashboardPage'));
const DevicesPage = lazy(() => import('@/features/devices/pages/DevicesPage'));
const DeviceDetailPage = lazy(() => import('@/features/devices/pages/DeviceDetailPage'));
const PairingPage = lazy(() => import('@/features/pairing/pages/PairingPage'));
const MediaPage = lazy(() => import('@/features/media/pages/MediaPage'));
const PlaylistsPage = lazy(() => import('@/features/playlists/pages/PlaylistsPage'));
const PlaylistEditorPage = lazy(() => import('@/features/playlists/pages/PlaylistEditorPage'));
const ReleasesPage = lazy(() => import('@/features/releases/pages/ReleasesPage'));
const SchedulesPage = lazy(() => import('@/features/schedules/pages/SchedulesPage'));

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="panel mx-auto mt-8 max-w-lg">
      <EmptyState
        title={t('common.state.notFoundTitle')}
        description={t('common.state.notFoundHint')}
        action={
          <Button variant="secondary" size="sm" onClick={() => navigate('/')}>
            {t('common.state.goHome')}
          </Button>
        }
      />
    </div>
  );
}

/** Trang tạm cho các mục sẽ được dựng ở giai đoạn sau — thay bằng lazy page tương ứng. */
function StagePlaceholder({ code, title }: { code: string; title: string }) {
  return (
    <div className="mx-auto max-w-[var(--content-max)] px-4 py-5 sm:px-6">
      <div className="panel panel-accent p-6">
        <p className="label-caps">{code}</p>
        <h1 className="mt-1 text-xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-3">
          Màn hình này thuộc giai đoạn triển khai tiếp theo. Khung dự án, phân quyền, phạm vi đơn vị và dữ liệu mô phỏng đã sẵn sàng.
        </p>
      </div>
    </div>
  );
}

function LoginRoute({ children }: { children: ReactNode }) {
  const user = useSessionStore((s) => s.user);
  const location = useLocation();
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }
  return <>{children}</>;
}

export function AppRouter() {
  return (
    <Suspense fallback={<CenterSpinner />}>
      <Routes>
        <Route
          path="/login"
          element={
            <LoginRoute>
              <LoginPage />
            </LoginRoute>
          }
        />
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<RequirePermission permission="dashboard.view"><DashboardPage /></RequirePermission>} />
            <Route path="devices" element={<RequirePermission permission="devices.view"><DevicesPage /></RequirePermission>} />
            <Route path="devices/:deviceId" element={<RequirePermission permission="devices.view"><DeviceDetailPage /></RequirePermission>} />
            <Route path="devices/pair" element={<RequirePermission permission="devices.pair"><PairingPage /></RequirePermission>} />
            <Route path="media" element={<RequirePermission permission="media.view"><MediaPage /></RequirePermission>} />
            <Route path="playlists" element={<RequirePermission permission="playlists.view"><PlaylistsPage /></RequirePermission>} />
            <Route path="playlists/:playlistId" element={<RequirePermission permission="playlists.view"><PlaylistEditorPage /></RequirePermission>} />
            <Route path="schedules" element={<RequirePermission permission="schedules.view"><SchedulesPage /></RequirePermission>} />
            <Route path="releases" element={<RequirePermission permission="releases.view"><ReleasesPage /></RequirePermission>} />
            <Route
              path="announcements"
              element={
                <RequirePermission permission="announcements.view">
                  <RequireFeature feature="announcements">
                    <StagePlaceholder code="VH-05" title={t('nav.announcements')} />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route path="screen-config" element={<RequirePermission permission="screenconfig.view"><StagePlaceholder code="mục 3.3" title={t('nav.screenConfig')} /></RequirePermission>} />
            <Route path="simulator" element={<RequirePermission permission="simulator.view"><StagePlaceholder code="VH-02" title={t('nav.simulator')} /></RequirePermission>} />
            <Route
              path="reports"
              element={
                <RequirePermission permission="reports.view">
                  <RequireFeature feature="reports">
                    <StagePlaceholder code="VH-03" title={t('nav.reports')} />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route
              path="download-policy"
              element={
                <RequirePermission permission="downloadpolicy.view">
                  <RequireFeature feature="downloadPolicy">
                    <StagePlaceholder code="VH-07" title={t('nav.downloadPolicy')} />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route path="incidents" element={<RequirePermission permission="incidents.view"><StagePlaceholder code="VH-01" title={t('nav.incidents')} /></RequirePermission>} />
            <Route path="system/units" element={<RequirePermission permission="units.view"><StagePlaceholder code="FE-05 · BE-04/05" title={t('nav.unitsUsers')} /></RequirePermission>} />
            <Route path="system/audit" element={<RequirePermission permission="audit.view"><StagePlaceholder code="BE-10" title={t('nav.auditLog')} /></RequirePermission>} />
            <Route path="forbidden" element={<ForbiddenPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
