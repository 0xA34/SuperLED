import { authHandlers } from './auth';
import { unitHandlers } from './units';
import { miscHandlers } from './misc';

/** Đăng ký tất cả handler MSW. Các feature khác bổ sung handler ở giai đoạn tương ứng. */
export const handlers = [...authHandlers, ...unitHandlers, ...miscHandlers];
