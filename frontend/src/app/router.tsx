import { lazy as lazyAudit } from 'react';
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
import { MOCK_ENABLED } from '@/shared/config/mock';

/** Các trang được nạp lười theo feature (code-splitting). */
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const DashboardPage = lazy(() => import('@/features/dashboard/pages/DashboardPage'));
const DevicesPage = lazy(() => import('@/features/devices/pages/DevicesPage'));
const DeviceDetailPage = lazy(() => import('@/features/devices/pages/DeviceDetailPage'));
const PairingPage = lazy(() => import('@/features/pairing/pages/PairingPage'));
const MediaPage = lazy(() => import('@/features/media/pages/MediaPage'));
const PlaylistsPage = lazy(() => import('@/features/playlists/pages/PlaylistsPage'));
const PlaylistEditorPage = lazy(() => import('@/features/playlists/pages/PlaylistEditorPage'));
const ReleasesPage = lazy(() => MOCK_ENABLED ? import('@/features/releases/pages/ReleasesPage') : import('@/features/releases/pages/BackendReleasesPage'));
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

/** Các trang nghiệp vụ được nạp theo nhu cầu. */
const AuditLogPage = lazyAudit(() => import('@/features/audit-log/pages/AuditLogPage'));

const ScreenConfigPage = lazyAudit(() => MOCK_ENABLED ? import('@/features/screen-config/pages/ScreenConfigPage') : import('@/features/backend-settings/BackendSettingsPage'));

const UnitsUsersPage = lazyAudit(() => import('@/features/units-users/pages/UnitsUsersPage'));

const IncidentsPage = lazyAudit(() => import('@/features/incidents/pages/IncidentsPage'));

const SimulatorPage = MOCK_ENABLED ? lazyAudit(() => import('@/features/simulator/pages/SimulatorPage')) : null;

const DownloadPolicyPage = lazyAudit(() => MOCK_ENABLED ? import('@/features/download-policy/pages/DownloadPolicyPage') : import('@/features/backend-settings/BackendSettingsPage'));

const ReportsPage = lazyAudit(() => import('@/features/reports/pages/ReportsPage'));

const AnnouncementsPage = lazyAudit(() => import('@/features/announcements/pages/AnnouncementsPage'));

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
                    <AnnouncementsPage />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route path="screen-config" element={<RequirePermission permission="screenconfig.view"><ScreenConfigPage /></RequirePermission>} />
            {MOCK_ENABLED && SimulatorPage && <Route path="simulator" element={<RequirePermission permission="simulator.view"><SimulatorPage /></RequirePermission>} />}
            <Route
              path="reports"
              element={
                <RequirePermission permission="reports.view">
                  <RequireFeature feature="reports">
                    <ReportsPage />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route
              path="download-policy"
              element={
                <RequirePermission permission="downloadpolicy.view">
                  <RequireFeature feature="downloadPolicy">
                    <DownloadPolicyPage />
                  </RequireFeature>
                </RequirePermission>
              }
            />
            <Route path="incidents" element={<RequirePermission permission="incidents.view"><IncidentsPage /></RequirePermission>} />
            <Route path="system/units" element={<RequirePermission permission="units.view"><UnitsUsersPage /></RequirePermission>} />
            <Route path="system/audit" element={<RequirePermission permission="audit.view"><AuditLogPage /></RequirePermission>} />
            <Route path="forbidden" element={<ForbiddenPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
