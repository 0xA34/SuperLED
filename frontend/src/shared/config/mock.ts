/** DEV mặc định bật mock; build production chỉ bật khi cấu hình rõ ràng. */
export const MOCK_ENABLED = import.meta.env.VITE_USE_MOCK === 'true' ||
  (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK !== 'false' && import.meta.env.VITE_API_MODE !== 'real');
