/** Mục 3.3 / NT-05 — hình học ảnh, dùng chung cho xem trước và Player Simulator. */
export type FitMode = 'CONTAIN' | 'COVER' | 'STRETCH';
export interface Size { width: number; height: number }
export interface Rect extends Size { x: number; y: number }
export interface FitGeometry { destination: Rect; source: Rect }

/** Nguồn và vùng đích tính theo pixel, cắt giữa đối xứng trong chế độ COVER. */
export function computeFit(source: Size, destination: Size, mode: FitMode): FitGeometry {
  if (![source.width, source.height, destination.width, destination.height].every((n) => Number.isFinite(n) && n > 0)) throw new RangeError('Kích thước phải là số dương.');
  const full = { x: 0, y: 0, width: source.width, height: source.height };
  if (mode === 'STRETCH') return { source: full, destination: { x: 0, y: 0, ...destination } };
  const scale = mode === 'CONTAIN' ? Math.min(destination.width / source.width, destination.height / source.height) : Math.max(destination.width / source.width, destination.height / source.height);
  if (mode === 'CONTAIN') {
    const width = source.width * scale; const height = source.height * scale;
    return { source: full, destination: { x: (destination.width - width) / 2, y: (destination.height - height) / 2, width, height } };
  }
  const width = destination.width / scale; const height = destination.height / scale;
  return { source: { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height }, destination: { x: 0, y: 0, ...destination } };
}
/** Vùng ảnh phải nằm trọn trong khung mã hóa và dùng tọa độ nguyên không âm. */
export function validateDisplayRegion(frame: Size, region: Rect): boolean {
  return [frame.width, frame.height, region.width, region.height].every((n) => Number.isSafeInteger(n) && n > 0)
    && [region.x, region.y].every((n) => Number.isSafeInteger(n) && n >= 0)
    && region.x + region.width <= frame.width && region.y + region.height <= frame.height;
}
