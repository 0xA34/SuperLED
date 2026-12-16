import { describe, expect, it } from 'vitest';
import { ACCEPTED_EXTENSIONS, extractExtension, isSimulatedCorrupt, parseTags, validateUploadFile } from './upload';

describe('validateUploadFile — kiểm tra định dạng tệp tải lên (FE-03 · BE-07)', () => {
  it('nhận đủ 7 định dạng: MP4, AVI, MOV, GIF, PNG, JPG, JPEG (không phân biệt hoa thường)', () => {
    expect([...ACCEPTED_EXTENSIONS]).toEqual(['mp4', 'avi', 'mov', 'gif', 'png', 'jpg', 'jpeg']);
    for (const ext of ['mp4', 'AVI', 'Mov', 'gif', 'PNG', 'jpg', 'JpEg']) {
      const v = validateUploadFile(`tep.${ext}`, 1234);
      expect(v.ok).toBe(true);
    }
  });

  it('phân loại VIDEO vs IMAGE đúng', () => {
    const v = validateUploadFile('a.mp4', 100);
    const i = validateUploadFile('a.png', 100);
    expect(v.ok && v.kind).toBe('VIDEO');
    expect(i.ok && i.kind).toBe('IMAGE');
  });

  it('từ chối định dạng khác — nêu rõ lý do UNSUPPORTED_TYPE', () => {
    for (const name of ['tai-lieu.pdf', 'script.exe', 'clip.mkv', 'noext', 'anh.webp']) {
      const v = validateUploadFile(name, 100);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.reason).toBe('UNSUPPORTED_TYPE');
    }
  });

  it('tên rỗng → EMPTY_NAME', () => {
    const v = validateUploadFile('   ', 100);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toBe('EMPTY_NAME');
  });

  it('extractExtension lấy phần sau dấu chấm cuối, không tính file ẩn', () => {
    expect(extractExtension('a.b.mp4')).toBe('mp4');
    expect(extractExtension('.bashrc')).toBe('');
    expect(extractExtension('ketthuc.')).toBe('');
    expect(extractExtension('KHONGCOCHAM')).toBe('');
  });
});

describe('isSimulatedCorrupt — mô phỏng tệp hỏng (tên chứa "hong" hoặc 0 byte)', () => {
  it('tên chứa "hong" (không phân biệt hoa thường) → hỏng', () => {
    expect(isSimulatedCorrupt('video_hong.mp4', 5000)).toBe(true);
    expect(isSimulatedCorrupt('HONG_IMG.png', 5000)).toBe(true);
  });
  it('dung lượng 0 → hỏng', () => {
    expect(isSimulatedCorrupt('bthuong.mp4', 0)).toBe(true);
  });
  it('tệp bình thường → không hỏng', () => {
    expect(isSimulatedCorrupt('hoa-phuong.mp4', 1024)).toBe(false);
  });
});

describe('parseTags', () => {
  it('tách theo dấu phẩy, bỏ trùng/rỗng, chữ thường', () => {
    expect(parseTags(' Tết, khai-truong , , Tết, UUDAI ')).toEqual(['tết', 'khai-truong', 'uudai']);
    expect(parseTags('')).toEqual([]);
  });
});
