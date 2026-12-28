import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { MOCK_ENABLED } from './shared/config/mock';

/**
 * Production mặc định không bật MSW; VITE_USE_MOCK=true bật mô phỏng.
 * API Go được bật mặc định; dev dùng proxy /api trong vite.config.ts.
 */
async function enableMocking(): Promise<void> {
  if (!MOCK_ENABLED) return;
  const { worker, startMockRuntime } = await import('./mocks/browser');
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: true,
  });
  startMockRuntime();
}

void enableMocking().then(() => {
  const container = document.getElementById('root');
  if (!container) throw new Error('Không tìm thấy #root');
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
