import { cx } from '@/shared/lib/cx';
import type { MediaDto } from '../types';
import { IconVideo, IconImage, IconFile } from '@/shared/ui/icons/media';

/** Sinh gradient ổn định từ thumbSeed — ảnh đại diện mô phỏng (không gọi mạng, chạy được trong iframe không mạng). */
function gradientFor(seed: number): string {
  const hue = (seed * 47) % 360;
  const hue2 = (hue + 58) % 360;
  return `linear-gradient(135deg, hsl(${hue} 58% 32%), hsl(${hue2} 62% 24%))`;
}

/** Ảnh đại diện media: gradient + icon loại; tệp Lỗi có dấu gạch chéo. */
export function MediaThumb({ media, size = 'card' }: { media: Pick<MediaDto, 'type' | 'thumbSeed' | 'status' | 'name'>; size?: 'card' | 'sm' }) {
  const dim = size === 'card' ? 'aspect-video' : 'h-10 w-14';
  const Icon = media.type === 'VIDEO' ? IconVideo : media.type === 'IMAGE' ? IconImage : IconFile;
  return (
    <div
      className={cx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line', dim)}
      style={{ background: media.status === 'FAILED' ? 'linear-gradient(135deg, hsl(350 45% 26%), hsl(20 40% 20%))' : gradientFor(media.thumbSeed) }}
      role="img"
      aria-label={`${media.type === 'VIDEO' ? 'Video' : 'Ảnh'}: ${media.name}`}
    >
      <Icon width={size === 'card' ? 26 : 16} height={size === 'card' ? 26 : 16} className={cx('text-white/70', media.status === 'FAILED' && 'text-danger-fg/80')} />
      {media.status === 'FAILED' ? (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="h-[140%] w-[2px] rotate-45 bg-danger-fg/70" />
        </span>
      ) : null}
    </div>
  );
}
