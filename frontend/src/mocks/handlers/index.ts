import { announcementHandlers } from './announcements';
import { reportHandlers } from './reports';
import { downloadPolicyHandlers } from './download-policy';
import { simulatorHandlers } from './simulator';
import { screenConfigHandlers } from './screen-config';
import { userManagementHandlers } from './user-management';
import { unitManagementHandlers } from './unit-management';
import { auditHandlers } from './audit';
import { authHandlers } from './auth';
import { unitHandlers } from './units';
import { miscHandlers } from './misc';
import { deviceHandlers } from './devices';
import { pairingHandlers } from './pairing';
import { mediaHandlers } from './media';
import { incidentHandlers } from './incidents';
import { playlistHandlers } from './playlists';
import { scheduleHandlers } from './schedules';
import { releaseHandlers } from './releases';

/** Đăng ký tất cả handler MSW. */
export const handlers = [
  ...auditHandlers,
  ...authHandlers,
  ...announcementHandlers,
  ...reportHandlers,
  ...downloadPolicyHandlers,
  ...screenConfigHandlers,
  ...simulatorHandlers,
  ...unitHandlers,
  ...unitManagementHandlers,
  ...userManagementHandlers,
  ...miscHandlers,
  ...deviceHandlers,
  ...pairingHandlers,
  ...mediaHandlers,
  ...incidentHandlers,
  ...playlistHandlers,
  ...scheduleHandlers,
  ...releaseHandlers,
];
