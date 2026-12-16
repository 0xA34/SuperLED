import { describe, expect, it } from 'vitest';
import { computeFit, validateDisplayRegion } from './fit';
describe('NT-05 · hình học vùng ảnh', () => {
  it('giữ tỷ lệ, căn giữa và có viền', () => {
    expect(computeFit({ width: 100, height: 100 }, { width: 200, height: 100 }, 'CONTAIN')).toEqual({ source: { x: 0, y: 0, width: 100, height: 100 }, destination: { x: 50, y: 0, width: 100, height: 100 } });
  });
  it('cắt giữa theo đúng vùng nguồn', () => {
    expect(computeFit({ width: 100, height: 100 }, { width: 200, height: 100 }, 'COVER').source).toEqual({ x: 0, y: 25, width: 100, height: 50 });
  });
  it('kéo giãn toàn bộ, từ chối kích thước không hợp lệ', () => {
    expect(computeFit({ width: 100, height: 100 }, { width: 100, height: 200 }, 'STRETCH').destination.height).toBe(200);
    expect(() => computeFit({ width: 0, height: 100 }, { width: 100, height: 100 }, 'CONTAIN')).toThrow();
  });
  it('kiểm tra banner nằm trọn trong khung mã hóa', () => {
    expect(validateDisplayRegion({ width: 1920, height: 1080 }, { x: 0, y: 200, width: 1920, height: 200 })).toBe(true);
    expect(validateDisplayRegion({ width: 1920, height: 1080 }, { x: 1, y: 0, width: 1920, height: 200 })).toBe(false);
    expect(validateDisplayRegion({ width: 1920, height: 1080 }, { x: -1, y: 0, width: 100, height: 200 })).toBe(false);
  });
});
