import { cx } from '@/shared/lib/cx';
import type { MediaDto } from '../types';
import { IconVideo, IconImage, IconFile } from '@/shared/ui/icons/media';
import { useEffect, useState } from 'react';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { backendApiRequest } from '@/shared/lib/api';

/** Sinh gradient ổn định từ thumbSeed — ảnh đại diện mô phỏng (không gọi mạng, chạy được trong iframe không mạng). */
function gradientFor(seed: number): string {
  const hue = (seed * 47) % 360;
  const hue2 = (hue + 58) % 360;
  return `linear-gradient(135deg, hsl(${hue} 58% 32%), hsl(${hue2} 62% 24%))`;
}

/** Ảnh đại diện media: gradient + icon loại; tệp Lỗi có dấu gạch chéo. */
export function MediaThumb({ media, size = 'card' }: { media: Pick<MediaDto, 'type' | 'thumbSeed' | 'status' | 'name'> & Partial<Pick<MediaDto, 'id' | 'unitId'>>; size?: 'card' | 'sm' }) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  useEffect(() => {
    if (MOCK_ENABLED || !media.id || !media.unitId || media.status !== 'READY') return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void backendApiRequest<Blob>(`/media/${encodeURIComponent(media.id)}/thumb?unit=${encodeURIComponent(media.unitId)}`, { responseType: 'blob', signal: controller.signal })
      .then(blob => { if (!controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setThumbnail(objectUrl); } }).catch(() => undefined);
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); setThumbnail(null); };
  }, [media.id, media.unitId, media.status]);
  const dim = size === 'card' ? 'aspect-video' : 'h-10 w-14';
  const Icon = media.type === 'VIDEO' ? IconVideo : media.type === 'IMAGE' ? IconImage : IconFile;
  return (
    <div
      className={cx('relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line', dim)}
      style={{ background: media.status === 'FAILED' ? 'linear-gradient(135deg, hsl(350 45% 26%), hsl(20 40% 20%))' : gradientFor(media.thumbSeed) }}
      role="img"
      aria-label={`${media.type === 'VIDEO' ? 'Video' : 'Ảnh'}: ${media.name}`}
    >
      {thumbnail ? <img src={thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon width={size === 'card' ? 26 : 16} height={size === 'card' ? 26 : 16} className={cx('text-white/70', media.status === 'FAILED' && 'text-danger-fg/80')} />}
      {media.status === 'FAILED' ? (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="h-[140%] w-[2px] rotate-45 bg-danger-fg/70" />
        </span>
      ) : null}
    </div>
  );
}
