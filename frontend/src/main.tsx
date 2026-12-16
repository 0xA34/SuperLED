import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './App';

/**
 * Chỉ bật MSW khi VITE_API_MODE !== 'real'.
 * Khi có Backend thật: đặt VITE_API_MODE=real và VITE_API_BASE_URL=https://api.example.com — không sửa component.
 */
async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_API_MODE === 'real') return;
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
