import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';
import { startSimulator } from './simulator/deviceSimulator';
import { startMediaWorker } from './simulator/mediaQueue';

/** Service worker MSW cho trình duyệt. Chỉ dùng khi chạy mock (VITE_API_MODE !== 'real'). */
export const worker = setupWorker(...handlers);

/** Khởi động các bộ mô phỏng nền: heartbeat thiết bị + worker chuyển mã FFmpeg. */
export function startMockRuntime(): void {
  startSimulator();
  startMediaWorker();
}
