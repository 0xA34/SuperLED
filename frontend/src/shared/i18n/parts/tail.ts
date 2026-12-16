/** Chuỗi i18n — phần tail (gộp trong vi.ts). */

export const errors = {
  generic: 'Đã có lỗi xảy ra',
  network: 'Không kết nối được máy chủ',
  forbidden: 'Bạn không có quyền thực hiện thao tác này',
  notFound: 'Không tìm thấy dữ liệu',
  conflict: 'Dữ liệu đã thay đổi, vui lòng tải lại',
} as const;

export const toast = {
  saved: 'Đã lưu thay đổi',
  deleted: 'Đã xóa',
  copied: 'Đã sao chép',
  error: 'Thao tác thất bại',
} as const;
