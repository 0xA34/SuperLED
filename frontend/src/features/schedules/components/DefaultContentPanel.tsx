import { useMemo, useState } from 'react';
import { t } from '@/shared/i18n';
import { Field, Select, Textarea } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { useDefaultContentMutation } from '../hooks';
import type { DefaultContentDto } from '../types';
import type { PlaylistDto } from '@/features/playlists/types';

/**
 * SRS 2.3 — Nội dung mặc định của đơn vị (phát khi không có lịch nào hiệu lực):
 * chọn playlist hoặc dòng chữ. Media hết hạn bị engine bỏ qua khi phát.
 */
export function DefaultContentPanel({
  unitId,
  unitName,
  current,
  playlists,
  canManage,
  lockedReason,
}: {
  unitId: string;
  unitName: string;
  current: DefaultContentDto | null;
  playlists: PlaylistDto[];
  canManage: boolean;
  lockedReason: string | null;
}) {
  const mut = useDefaultContentMutation();
  const unitPlaylists = useMemo(() => playlists.filter((p) => p.unitId === unitId), [playlists, unitId]);

  const [playlistId, setPlaylistId] = useState<string>('');
  const [text, setText] = useState('');

  // Nạp lại khi đổi đơn vị hoặc dữ liệu server đổi (updatedAt).
  const loadKey = `${unitId}:${current?.updatedAt ?? ''}:${current?.playlistId ?? ''}:${current?.text ?? ''}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (loadedKey !== loadKey) {
    setLoadedKey(loadKey);
    setPlaylistId(current?.playlistId ?? '');
    setText(current?.text ?? '');
  }

  const dirty = (current?.playlistId ?? '') !== playlistId || (current?.text ?? '') !== text.trim();

  const save = (): void => {
    mut.mutate({ unitId, playlistId: playlistId || null, text: text.trim() || null });
  };

  return (
    <section className="panel flex flex-col gap-3 p-4" aria-label={t('schedules.defaultContent.title')}>
      <div>
        <h2 className="text-sm font-semibold text-ink">{t('schedules.defaultContent.title')}</h2>
        <p className="mt-0.5 max-w-3xl text-xs text-ink-3">{t('schedules.defaultContent.hint')}</p>
      </div>
      <p className="text-2xs text-ink-3">
        {unitName} · {t('schedules.defaultContent.engineOrder')}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('schedules.defaultContent.playlist')} htmlFor="dc-playlist">
          <Select id="dc-playlist" value={playlistId} disabled={!canManage} onChange={(e) => setPlaylistId(e.target.value)}>
            <option value="">{t('schedules.defaultContent.playlistNone')}</option>
            {unitPlaylists.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label={t('schedules.defaultContent.text')} htmlFor="dc-text">
          <Textarea
            id="dc-text"
            rows={1}
            maxLength={160}
            value={text}
            disabled={!canManage}
            placeholder={t('schedules.defaultContent.textPlaceholder')}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button
          size="sm"
          variant="primary"
          loading={mut.isPending}
          disabled={!dirty || !canManage}
          lockedReason={canManage ? null : lockedReason}
          onClick={save}
        >
          {t('schedules.defaultContent.save')}
        </Button>
      </div>
    </section>
  );
}
