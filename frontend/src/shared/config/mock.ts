/** API thật mặc định ở cả dev và production. Test giữ nguyên hợp đồng MSW. */
export const MOCK_ENABLED = import.meta.env.MODE === 'test' || import.meta.env.VITE_USE_MOCK === 'true';
