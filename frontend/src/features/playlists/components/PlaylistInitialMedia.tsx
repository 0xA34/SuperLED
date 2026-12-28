import { Link } from 'react-router-dom';
import { useMediaQuery } from '@/features/media/hooks';
import { Checkbox } from '@/shared/ui/Field';
import { EmptyState, ErrorState, SkeletonText } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import type { PlaylistItemInput } from '../types';

/** Go validates playlists on creation, so the first save must include media. */
export function PlaylistInitialMedia({ unitId, items, onChange, onClose }: {
  unitId: string;
  items: PlaylistItemInput[];
  onChange: (items: PlaylistItemInput[]) => void;
  onClose: () => void;
}) {
  const query = useMediaQuery();
  const available = (query.data?.media ?? []).filter(m => m.unitId === unitId && m.status === 'READY');
  if (query.isLoading) return <SkeletonText lines={3} />;
  if (query.error) return <ErrorState compact onRetry={() => void query.refetch()} description={query.error instanceof Error ? query.error.message : undefined} />;
  if (!available.length) return <div className="space-y-2">
    <EmptyState compact title={t('playlists.create.noMedia')} description={t('playlists.create.uploadFirst')} />
    <Link to="/media" onClick={onClose} className="text-sm text-accent-text underline">{t('playlists.create.openMedia')}</Link>
  </div>;
  return <div className="space-y-2">
    <p className="text-xs leading-relaxed text-ink-3">{t('playlists.create.mediaHint')}</p>
    <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-line p-3">
      {available.map(m => <Checkbox key={m.id} label={m.name} checked={items.some(i => i.mediaId === m.id)}
        onChange={checked => onChange(checked ? [...items, { mediaId: m.id, imageDurationSec: m.type === 'IMAGE' ? 10 : null }] : items.filter(i => i.mediaId !== m.id))} />)}
    </div>
    <p className="text-xs text-ink-3">{t('playlists.create.mediaSelected', { count: items.length })}</p>
  </div>;
}
