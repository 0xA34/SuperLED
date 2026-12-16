import { MOCK_ENABLED } from '@/shared/config/mock';
import type { Permission } from '@/shared/auth/permissions';
import type { FeatureKey } from '@/shared/types/domain';
import type { IconName } from '@/shared/ui/icons';
import type { I18nKey } from '@/shared/i18n';

export interface NavItem {
  path: string;
  labelKey: I18nKey;
  icon: IconName;
  permission: Permission;
  /** Cờ tính năng theo đơn vị — tắt thì ẩn mục khỏi menu (SRS 1.2: "bật theo nhu cầu từng đơn vị"). */
  feature?: FeatureKey;
  srs: string;
  /** Hiển thị badge số lượng chờ ghép (FE-02). */
  badge?: 'pendingPairing';
}

export interface NavSection {
  id: string;
  labelKey: I18nKey;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'monitoring',
    labelKey: 'nav.sectionMonitoring',
    items: [
      { path: '/', labelKey: 'nav.dashboard', icon: 'dashboard', permission: 'dashboard.view', srs: 'FE-01' },
      { path: '/devices', labelKey: 'nav.devices', icon: 'monitor', permission: 'devices.view', srs: 'FE-02 · BE-06' },
      { path: '/devices/pair', labelKey: 'nav.pairing', icon: 'link', permission: 'devices.pair', srs: 'FE-02 · BE-06', badge: 'pendingPairing' },
      { path: '/incidents', labelKey: 'nav.incidents', icon: 'siren', permission: 'incidents.view', srs: 'VH-01' },
    ],
  },
  {
    id: 'content',
    labelKey: 'nav.sectionContent',
    items: [
      { path: '/media', labelKey: 'nav.media', icon: 'folder', permission: 'media.view', srs: 'FE-03 · BE-07' },
      { path: '/playlists', labelKey: 'nav.playlists', icon: 'listMusic', permission: 'playlists.view', srs: 'BE-09' },
      { path: '/schedules', labelKey: 'nav.schedules', icon: 'calendarClock', permission: 'schedules.view', srs: 'FE-04' },
      { path: '/releases', labelKey: 'nav.releases', icon: 'send', permission: 'releases.view', srs: 'VH-06 · BE-09' },
      {
        path: '/announcements',
        labelKey: 'nav.announcements',
        icon: 'megaphone',
        permission: 'announcements.view',
        feature: 'announcements',
        srs: 'VH-05',
      },
    ],
  },
  {
    id: 'ops',
    labelKey: 'nav.sectionOps',
    items: [
      { path: '/screen-config', labelKey: 'nav.screenConfig', icon: 'sliders', permission: 'screenconfig.view', srs: 'mục 3.3' },
      ...(MOCK_ENABLED ? [{ path: '/simulator', labelKey: 'nav.simulator', icon: 'crosshair', permission: 'simulator.view', srs: 'VH-02' } as NavItem] : []),
      { path: '/reports', labelKey: 'nav.reports', icon: 'barChart', permission: 'reports.view', feature: 'reports', srs: 'VH-03' },
      {
        path: '/download-policy',
        labelKey: 'nav.downloadPolicy',
        icon: 'downloadCloud',
        permission: 'downloadpolicy.view',
        feature: 'downloadPolicy',
        srs: 'VH-07',
      },
    ],
  },
  {
    id: 'system',
    labelKey: 'nav.sectionSystem',
    items: [
      { path: '/system/units', labelKey: 'nav.unitsUsers', icon: 'building', permission: 'units.view', srs: 'FE-05 · BE-04/05' },
      { path: '/system/audit', labelKey: 'nav.auditLog', icon: 'history', permission: 'audit.view', srs: 'BE-10' },
    ],
  },
];

/** Danh sách phẳng mọi route trong menu — dùng cho Command Palette và kiểm tra quyền. */
export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);
