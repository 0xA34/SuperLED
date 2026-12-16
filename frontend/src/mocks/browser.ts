import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

/** Service worker MSW cho trình duyệt. Chỉ dùng khi chạy mock (VITE_API_MODE !== 'real'). */
export const worker = setupWorker(...handlers);
