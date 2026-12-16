/**
 * Chuỗi giao diện tập trung — tiếng Việt có dấu.
 * Không hard-code chuỗi trong component. Khóa theo cấu trúc `feature.khuVuc.khoa`.
 * Các phần nhỏ nằm ở `parts/*.ts` (giữ mỗi file ≤ 300 dòng) và được ghép lại tại đây.
 */
import { app, common, nav, roles, perm, status, scope, palette, dev } from './parts/common';
import { auth } from './parts/auth';
import { dashboard } from './parts/dashboard';
import { errors, toast } from './parts/tail';
import { devices } from './parts/devices';
import { pairing } from './parts/pairing';
import { media } from './parts/media';
import { playlists } from './parts/playlists';
import { schedules } from './parts/schedules';
import { releases } from './parts/releases';

export const vi = {
  app,
  common,
  nav,
  roles,
  perm,
  status,
  scope,
  palette,
  dev,
  auth,
  dashboard,
  devices,
  pairing,
  media,
  playlists,
  schedules,
  releases,
  errors,
  toast,
} as const;

type DeepStringify<T> = { [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]> };
export type Dictionary = DeepStringify<typeof vi>;
