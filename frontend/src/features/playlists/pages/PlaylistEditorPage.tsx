import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Textarea } from '@/shared/ui/Field';
import { Banner, EmptyState, ErrorState, SkeletonText } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { formatClock } from '@/shared/lib/format';
import { usePermission } from '@/shared/auth/usePermission';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { useMediaQuery } from '@/features/media/hooks';
import { usePlaylistQuery, useUpdatePlaylistMutation } from '../hooks';
import { PlaylistItemsDnd } from '../components/PlaylistItemsDnd';
import { PlaylistAddPanel } from '../components/PlaylistAddPanel';
import {
  editorDirty,
  itemDurationSec,
  reindexItems,
  toEditorItems,
  validateEditorItems,
  type EditorItem,
} from '../logic';
import { IconPlus } from '@/shared/ui/icons/actions';
import { IconArrowRight } from '@/shared/ui/icons/extra';
import { IconListMusic } from '@/shared/ui/icons/nav';
import type { MediaDto } from '@/features/media/types';
import { MOCK_ENABLED } from '@/shared/config/mock';

/**
 * BE-09 — Trình biên tập playlist: kéo-thả (bàn phím được), thêm/gỡ media, thời lượng ảnh.
 * Thứ tự luôn duy nhất (chuẩn hóa 0..n-1 khi gửi). Chỉ media READY cùng đơn vị.
 */
export default function PlaylistEditorPage() {
  const { playlistId } = useParams<{ playlistId: string }>();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const playlistQ = usePlaylistQuery(playlistId ?? null);
  const mediaQ = useMediaQuery();
  const managePerm = usePermission('playlists.manage');
  const updateMut = useUpdatePlaylistMutation();

  const playlist = playlistQ.data?.playlist ?? null;
  const meta = playlistQ.data?.meta ?? null;
  const mediaById = useMemo(() => new Map((mediaQ.data?.media ?? []).map((m) => [m.id, m])), [mediaQ.data]);
  const unit = scope.units.find((u) => u.id === playlist?.unitId);
  const canWrite = managePerm.allowed && Boolean(playlist && scope.writableUnitIds.has(playlist.unitId));

  // State biên tập khởi tạo một lần khi nạp xong playlist (đồng bộ bằng key theo id + updatedAt).
  const [editorKey, setEditorKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<EditorItem[]>([]);
  const [revision, setRevision] = useState<number | undefined>();

  const loadKey = playlist ? `${playlist.id}:${MOCK_ENABLED ? playlist.updatedAt : ''}` : null;
  if (playlist && editorKey !== loadKey) {
    setEditorKey(loadKey);
    setName(playlist.name);
    setDescription(playlist.description ?? '');
    setItems(toEditorItems(playlist));
    setRevision(playlist.revision);
  }

  const existingIds = useMemo(() => new Set(items.map((it) => it.mediaId)), [items]);
  const errors = useMemo(() => validateEditorItems(items, mediaById), [items, mediaById]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = playlist ? editorDirty(name, description, items, playlist) : false;
  const stale = !MOCK_ENABLED && revision !== undefined && playlist?.revision !== revision;
  const invalidContent = !name.trim() || (!MOCK_ENABLED && items.length === 0);
  const totalSeconds = useMemo(
    () => items.reduce((sum, it) => sum + itemDurationSec(it, mediaById.get(it.mediaId)), 0),
    [items, mediaById],
  );
  const missingMedia = items.filter((it) => !mediaById.has(it.mediaId)).map((it) => it.mediaId);

  const onSave = (): void => {
    if (!playlist || hasErrors || invalidContent) return;
    updateMut.mutate({
      playlistId: playlist.id,
      input: {
        ...(revision !== undefined ? { revision } : {}),
        name: name.trim(),
        description: description.trim() || null,
        items: reindexItems(items).map((it) => ({
          mediaId: it.mediaId,
          imageDurationSec: mediaById.get(it.mediaId)?.type === 'IMAGE' ? (it.imageDurationSec ?? 10) : null,
        })),
      },
    }, { onSuccess: saved => {
      setName(saved.name); setDescription(saved.description ?? ''); setItems(toEditorItems(saved)); setRevision(saved.revision);
    } });
  };

  const onAddMedia = (m: MediaDto): void => {
    setItems((prev) => reindexItems([...prev, { key: m.id, mediaId: m.id, imageDurationSec: m.type === 'IMAGE' ? 10 : null }]));
  };

  const onChangeImageDuration = (index: number, seconds: number): void => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, imageDurationSec: Number.isFinite(seconds) ? seconds : 0 } : it)));
  };

  if (playlistQ.isLoading) {
    return (
      <Page>
        <div className="panel p-5"><SkeletonText lines={8} /></div>
      </Page>
    );
  }
  if (playlistQ.error || !playlist) {
    return (
      <Page>
        {playlistQ.error && (playlistQ.error as { status?: number }).status !== 404 ? (
          <ErrorState onRetry={() => void playlistQ.refetch()} description={playlistQ.error instanceof Error ? playlistQ.error.message : undefined} />
        ) : (
          <EmptyState
            icon={<IconListMusic width={20} height={20} />}
            title={t('playlists.editor.notFound')}
            action={<Link to="/playlists" className="text-xs font-medium text-accent-text hover:underline">{t('playlists.editor.back')}</Link>}
          />
        )}
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={t('playlists.editor.title')}
        srs="BE-09"
        badge={<span className="rounded-xs border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-ink-3">{unit?.name ?? playlist.unitId}</span>}
        description={
          <Link to="/playlists" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
            {t('playlists.editor.back')}
          </Link>
        }
        actions={
          <>
            {dirty ? <span className="text-2xs text-warn-fg">{t('playlists.editor.dirtyNote')}</span> : null}
            <Button
              size="sm"
              variant="primary"
              iconLeft={<IconArrowRight width={14} height={14} />}
              loading={updateMut.isPending}
              disabled={!dirty || hasErrors || invalidContent || !canWrite}
              lockedReason={canWrite ? null : managePerm.reason || t('playlists.editor.readOnly')}
              onClick={onSave}
            >
              {updateMut.isPending ? t('playlists.editor.saving') : t('playlists.editor.save')}
            </Button>
          </>
        }
      />

      {meta && meta.releaseCount > 0 ? (
        <Banner tone="info">{t('playlists.editor.releaseNote', { count: meta.releaseCount })}</Banner>
      ) : null}
      {!canWrite ? <Banner tone="warn">{t('playlists.editor.readOnly')}</Banner> : null}
      {!MOCK_ENABLED && dirty && invalidContent && <Banner tone="warn">Playlist cần tên và ít nhất một tệp nội dung để lưu.</Banner>}
      {stale && <Banner tone="warn">Bản nháp đã thay đổi. Nội dung đang soạn được giữ lại; tải dữ liệu mới trước khi sửa tiếp.
        <Button size="sm" onClick={() => { setName(playlist.name); setDescription(playlist.description ?? ''); setItems(toEditorItems(playlist)); setRevision(playlist.revision); }}>Tải dữ liệu mới</Button>
      </Banner>}
      {missingMedia.length > 0 ? (
        <Banner tone="danger">{`${t('playlists.editor.notReady')}: ${missingMedia.join(', ')}`}</Banner>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <div className="panel flex flex-col gap-3 p-4">
            <Field label={t('playlists.editor.nameLabel')} htmlFor="pl-edit-name" required>
              <Input id="pl-edit-name" value={name} maxLength={80} disabled={!canWrite} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t('playlists.editor.descriptionLabel')} htmlFor="pl-edit-desc">
              <Textarea id="pl-edit-desc" value={description} maxLength={240} rows={2} disabled={!canWrite} onChange={(e) => setDescription(e.target.value)} />
            </Field>
          </div>

          <section className="panel flex flex-col gap-2 p-4" aria-label={t('playlists.editor.itemsTitle')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">{t('playlists.editor.itemsTitle')}</h2>
              <span className="text-2xs text-ink-3 tnum">{t('playlists.editor.totalDuration', { duration: formatClock(totalSeconds) })}</span>
            </div>
            <p className="text-2xs text-ink-3">{t('playlists.editor.orderHint')}</p>

            {items.length === 0 ? (
              <EmptyState compact icon={<IconPlus width={18} height={18} />} title={t('playlists.editor.itemsEmpty')} />
            ) : (
              <PlaylistItemsDnd
                items={items}
                mediaById={mediaById}
                errors={errors}
                disabled={!canWrite}
                onChangeOrder={(next) => setItems(next)}
                onChangeImageDuration={onChangeImageDuration}
                onRemove={(index) => setItems((prev) => reindexItems(prev.filter((_, i) => i !== index)))}
              />
            )}
            <Banner tone="idle">{t('playlists.editor.savedNote')}</Banner>
          </section>
        </div>

        <PlaylistAddPanel
          media={mediaQ.data?.media ?? []}
          unitId={playlist.unitId}
          existingIds={existingIds}
          disabled={!canWrite}
          onAdd={onAddMedia}
        />
      </div>
    </Page>
  );
}
