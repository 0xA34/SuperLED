/**
 * Kiểm tra tệp tải lên kho media (FE-03 · BE-07).
 * Hàm thuần: chỉ nhìn tên + dung lượng, không đụng File API → test dễ và dùng lại ở mock "server".
 */
export const ACCEPTED_EXTENSIONS = ['mp4', 'avi', 'mov', 'gif', 'png', 'jpg', 'jpeg'] as const;

export type AcceptedExtension = (typeof ACCEPTED_EXTENSIONS)[number];
export type UploadKind = 'VIDEO' | 'IMAGE';

const VIDEO_EXT: readonly AcceptedExtension[] = ['mp4', 'avi', 'mov'];

const MIME_BY_EXT: Record<AcceptedExtension, string> = {
  mp4: 'video/mp4',
  avi: 'video/x-msvideo',
  mov: 'video/quicktime',
  gif: 'image/gif',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

export type UploadValidation =
  | { ok: true; ext: AcceptedExtension; kind: UploadKind; mimeType: string }
  | { ok: false; reason: 'UNSUPPORTED_TYPE' | 'EMPTY_NAME' };

export function extractExtension(name: string): string {
  const i = name.lastIndexOf('.');
  if (i <= 0 || i === name.length - 1) return '';
  return name.slice(i + 1).toLowerCase();
}

export function validateUploadFile(name: string, _sizeBytes: number): UploadValidation {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, reason: 'EMPTY_NAME' };
  const ext = extractExtension(trimmed);
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) return { ok: false, reason: 'UNSUPPORTED_TYPE' };
  const e = ext as AcceptedExtension;
  const kind: UploadKind = VIDEO_EXT.includes(e) ? 'VIDEO' : 'IMAGE';
  return { ok: true, ext: e, kind, mimeType: MIME_BY_EXT[e] };
}

/** Tệp "hỏng" theo mô phỏng: tên chứa "hong" hoặc dung lượng 0 → tiến trình kết thúc ở trạng thái Lỗi. */
export function isSimulatedCorrupt(name: string, sizeBytes: number): boolean {
  if (sizeBytes <= 0) return true;
  return /hong/i.test(name);
}

/** Thẻ nhập tay "a, b, c" → mảng đã chuẩn hóa (bỏ rỗng, trùng; giữ thứ tự). */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(',')) {
    const t = raw.trim().toLowerCase();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}
