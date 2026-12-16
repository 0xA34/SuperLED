/** Định dạng số liệu theo chuẩn hiển thị Việt Nam. */

const intFmt = new Intl.NumberFormat('vi-VN');
const decFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 1 });

export function formatInt(n: number): string {
  return intFmt.format(Math.round(n));
}

export function formatDecimal(n: number, digits = 1): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits }).format(n);
}

/** Dung lượng: B / KB / MB / GB / TB. Ví dụ: 1,2 GB, 512 MB. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${intFmt.format(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  // Dưới 10 thì hiện 1 chữ số thập phân, từ 10 trở lên làm tròn để cột số gọn.
  return `${value >= 10 ? intFmt.format(Math.round(value)) : decFmt.format(value)} ${units[i]}`;
}

/** Đồng hồ thời lượng: mm:ss hoặc h:mm:ss. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Thời lượng dạng chữ: "1 giờ 5 phút", "45 giây". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} giây`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return m === 0 ? `${s} giây` : `${m} phút${s % 60 ? ` ${s % 60} giây` : ''}`;
  return `${h} giờ${m ? ` ${m} phút` : ''}`;
}

/** Bitrate: kbps → "800 kbps" / "4,5 Mbps". */
export function formatBitrate(kbps: number): string {
  if (!Number.isFinite(kbps) || kbps <= 0) return '—';
  if (kbps < 1000) return `${intFmt.format(kbps)} kbps`;
  return `${decFmt.format(kbps / 1000)} Mbps`;
}

export function formatPercent(part: number, total: number): string {
  if (!total) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}
