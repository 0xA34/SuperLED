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
  ...authHandlers,
  ...unitHandlers,
  ...miscHandlers,
  ...deviceHandlers,
  ...pairingHandlers,
  ...mediaHandlers,
  ...incidentHandlers,
  ...playlistHandlers,
  ...scheduleHandlers,
  ...releaseHandlers,
];
