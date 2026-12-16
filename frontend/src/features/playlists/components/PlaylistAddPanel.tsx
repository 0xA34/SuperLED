import { useMemo, useState } from 'react';
import { t } from '@/shared/i18n';
import { Input } from '@/shared/ui/Field';
import { EmptyState } from '@/shared/ui/States';
import { Button } from '@/shared/ui/Button';
import { MediaThumb } from '@/features/media/components/MediaThumb';
import { formatClock } from '@/shared/lib/format';
import { availableForPlaylist } from '../logic';
import type { MediaDto } from '@/features/media/types';
import { IconPlus } from '@/shared/ui/icons/actions';
import { IconSearch } from '@/shared/ui/icons/nav';
import { IconImage } from '@/shared/ui/icons/media';

/** Cột phải trình biên tập: thêm media READY cùng đơn vị chưa có trong playlist (tìm theo tên). */
export function PlaylistAddPanel({
  media,
  unitId,
  existingIds,
  disabled,
  onAdd,
}: {
  media: readonly MediaDto[];
  unitId: string;
  existingIds: ReadonlySet<string>;
  disabled?: boolean;
  onAdd: (m: MediaDto) => void;
}) {
  const [search, setSearch] = useState('');
  const available = useMemo(
    () => availableForPlaylist(media, unitId, existingIds, search),
    [media, unitId, existingIds, search],
  );

  return (
    <section className="panel flex flex-col gap-2 p-3" aria-label={t('playlists.editor.addTitle')}>
      <h2 className="text-sm font-semibold text-ink">{t('playlists.editor.addTitle')}</h2>
      <label className="relative">
        <span className="sr-only">{t('playlists.editor.addSearch')}</span>
        <IconSearch width={14} height={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('playlists.editor.addSearch')}
          className="pl-8"
          aria-label={t('playlists.editor.addSearch')}
        />
      </label>

      {available.length === 0 ? (
        <EmptyState compact title={t('playlists.editor.addEmpty')} />
      ) : (
        <ul className="flex max-h-[520px] flex-col gap-1.5 overflow-y-auto pr-1">
          {available.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-2 py-1.5">
              <MediaThumb media={m} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink" title={m.name}>{m.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-2xs text-ink-3">
                  {m.type === 'IMAGE' ? <IconImage width={11} height={11} aria-hidden="true" /> : null}
                  <span className="tnum">{m.type === 'IMAGE' ? `${m.durationSec || 10}s` : formatClock(m.durationSec)}</span>
                </p>
              </div>
              <Button
                size="xs"
                variant="secondary"
                iconLeft={<IconPlus width={12} height={12} />}
                disabled={disabled}
                onClick={() => onAdd(m)}
              >
                {t('playlists.editor.addAction')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
