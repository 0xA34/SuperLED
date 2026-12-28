import { useState } from 'react';
import { Drawer, DetailList, DetailRow } from '@/shared/ui/Drawer';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/shared/ui/Tabs';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { Banner, EmptyState, ErrorState, SkeletonText } from '@/shared/ui/States';
import { StatusBadge, MediaStatusBadge } from '@/shared/ui/StatusBadge';
import { InfoNote } from '@/shared/ui/WorkflowBadges';
import { t } from '@/shared/i18n';
import { formatBytes } from '@/shared/lib/format';
import { formatDateTime } from '@/shared/lib/datetime';
import { useScope, useFeatureFlag } from '@/shared/hooks/useUnits';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useDeleteMediaMutation, useMediaDetailQuery, useMediaQuery } from '../hooks';
import { MediaThumb } from './MediaThumb';
import { MediaExpiryTab } from './MediaExpiryTab';
import { ExpiryBadge } from './MediaCard';
import { durationLabel } from '../logic';
import type { MediaDto, MediaUsagePlaceDto } from '../types';
import { IconTrash, IconLock } from '@/shared/ui/icons/actions';
import { IconInfo, IconCircleAlert } from '@/shared/ui/icons/status';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { BackendMediaTags } from './BackendMediaTags';
import { BackendMediaPreview } from './BackendMediaPreview';

function OutputStatusBadge({ status }: { status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED' }) {
  if (status === 'PENDING') return <StatusBadge tone="idle" size="sm" icon={<IconInfo width={13} height={13} />}>{t('media.upload.stage.PENDING')}</StatusBadge>;
  if (status === 'READY') return <StatusBadge tone="ok" size="sm">{t('media.upload.stage.READY')}</StatusBadge>;
  if (status === 'FAILED') return <StatusBadge tone="danger" size="sm">{t('media.upload.stage.FAILED')}</StatusBadge>;
  return <StatusBadge tone="info" size="sm">{t('media.detail.outputs.processing')}</StatusBadge>;
}

function UsageList({ usage }: { usage: MediaUsagePlaceDto[] }) {
  if (usage.length === 0) {
    return <EmptyState compact title={t('media.detail.usage.empty')} />;
  }
  return (
    <div className="flex flex-col gap-3">
      <InfoNote tone="info" icon={<IconInfo width={13} height={13} />}>
        {t('media.detail.usage.hint')}
      </InfoNote>
      <ul className="flex flex-col gap-1.5">
        {usage.map((u) => (
          <li key={`${u.kind}-${u.id}`} className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-2">
            <span className="min-w-0 truncate text-sm text-ink">
              {u.kind === 'PLAYLIST'
                ? t('media.detail.usage.inPlaylist', { name: u.name })
                : t('media.detail.usage.inRelease', { n: u.name.replace(/^v/, ''), state: u.effective ? t('media.detail.usage.inReleaseActive') : t('media.detail.usage.inReleaseDraft') })}
            </span>
            <StatusBadge tone={u.effective ? 'warn' : 'idle'} size="sm">
              {u.kind === 'RELEASE' ? (u.effective ? t('media.detail.usage.inReleaseActive') : t('media.detail.usage.inReleaseDraft')) : t('media.detail.usage.inPlaylist', { name: '' }).trim()}
            </StatusBadge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Drawer chi tiết media (FE-03 · BE-08 · VH-04): ảnh đại diện, thông số gốc, bản xuất theo cấu hình màn hình,
 * nơi đang sử dụng, tab Hiệu lực (VH-04) chỉ khi cờ contentExpiry bật. Xóa có ConfirmDialog nêu hậu quả.
 */
export function MediaDetailDrawer({ mediaId, onClose }: { mediaId: string | null; onClose: () => void }) {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const expiryFlag = useFeatureFlag('contentExpiry');
  const detailQ = useMediaDetailQuery(mediaId);
  const mediaQ = useMediaQuery();
  const deleteMut = useDeleteMediaMutation();
  const deletePerm = usePermission('media.delete');
  const editPerm = usePermission('media.edit');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Ưu tiên dữ liệu detail; khi vừa đổi hạn, invalidate media list giúp drawer đồng bộ.
  const media: MediaDto | null = detailQ.data?.media ?? mediaQ.data?.media.find((m) => m.id === mediaId) ?? null;
  const usage = detailQ.data?.usage ?? [];
  const unitName = (id: string): string => scope.units.find((u) => u.id === id)?.name ?? id;
  const timezone = scope.units.find((u) => u.id === media?.unitId)?.timezone ?? scope.timezone;

  const effectiveUsage = usage.filter((u) => u.effective);
  const placesText = effectiveUsage.map((u) => (u.kind === 'RELEASE' ? t('media.detail.usage.inRelease', { n: u.name.replace(/^v/, ''), state: t('media.detail.usage.inReleaseActive') }) : t('media.detail.usage.inPlaylist', { name: u.name }))).join(', ');

  const onConfirmDelete = (): void => {
    if (!media) return;
    deleteMut.mutate(media.id, {
      onSuccess: () => {
        setConfirmDelete(false);
        onClose();
      },
      onError: () => setConfirmDelete(false),
    });
  };

  return (
    <>
      <Drawer
        open={Boolean(mediaId)}
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
        title={media?.name ?? t('media.detail.title')}
        subtitle={media ? t('media.detail.subtitle', { type: t(`media.type.${media.type}` as 'media.type.VIDEO'), size: formatBytes(media.sizeBytes) }) : undefined}
        width="lg"
        footer={
          media ? (
            <>
              <span className="mr-auto flex items-center gap-2">
                <MediaStatusBadge status={media.status} size="sm" />
                <ExpiryBadge expiry={media.expiry} />
              </span>
              <Button
                size="sm"
                variant="danger"
                iconLeft={<IconTrash width={14} height={13} />}
                lockedReason={deletePerm.allowed ? null : deletePerm.reason}
                onClick={() => setConfirmDelete(true)}
              >
                {t('media.delete.button')}
              </Button>
            </>
          ) : null
        }
      >
        {detailQ.error && !media ? (
          <ErrorState compact onRetry={() => void detailQ.refetch()} description={detailQ.error instanceof Error ? detailQ.error.message : undefined} />
        ) : !media ? (
          <SkeletonText lines={8} />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-36 shrink-0">
                <MediaThumb media={media} />
              </div>
              <div className="min-w-0 flex-1 text-xs text-ink-3">
                <p className="text-sm font-medium text-ink">{unitName(media.unitId)}</p>
                <p className="mt-0.5 tnum">{formatDateTime(media.uploadedAt, timezone, true)}</p>
                {media.status === 'FAILED' ? (
                  <p className="mt-1 text-danger-fg">
                    {!MOCK_ENABLED && media.failureReason ? media.failureReason : t(`media.upload.reason.${(media.failureReason ?? 'TRANSCODE_FAILED') as 'media.upload.reason.CORRUPT_FILE'}`)}
                  </p>
                ) : null}
              </div>
            </div>

            <Tabs defaultValue="info">
              <TabsList label={t('media.detail.title')} className="mb-3">
                <TabsTrigger value="info">{t('media.detail.tabInfo')}</TabsTrigger>
                <TabsTrigger value="outputs">{t('media.detail.tabOutputs')}</TabsTrigger>
                <TabsTrigger value="usage">{t('media.detail.tabUsage')}</TabsTrigger>
                {expiryFlag ? <TabsTrigger value="expiry">{t('media.detail.tabExpiry')}</TabsTrigger> : null}
              </TabsList>

              <TabsContent value="info">
                {!MOCK_ENABLED && media.status === 'READY' && <BackendMediaPreview key={media.id} mediaId={media.id} unitId={media.unitId} type={media.type} />}
                {!MOCK_ENABLED && <BackendMediaTags key={`${media.id}:${media.tags.join(',')}`} mediaId={media.id} tags={media.tags} canEdit={editPerm.allowed && scope.writableUnitIds.has(media.unitId)} />}
                <DetailList>
                  <DetailRow label={t('media.detail.info.originalName')}>{media.name}</DetailRow>
                  <DetailRow label={t('media.detail.info.type')}>{t(`media.type.${media.type}` as 'media.type.VIDEO')}</DetailRow>
                  <DetailRow label={t('media.detail.info.size')}>
                    <span className="tnum">{formatBytes(media.sizeBytes)}</span>
                  </DetailRow>
                  <DetailRow label={t('media.detail.info.duration')}>
                    <span className="tnum">{durationLabel(media)}</span>
                  </DetailRow>
                  <DetailRow label={t('media.detail.info.resolution')}>
                    <span className="tnum">
                      {media.width}×{media.height}
                    </span>
                  </DetailRow>
                  <DetailRow label={t('media.detail.info.checksum')} mono>
                    <span className="break-all text-2xs">{media.checksumSha256}</span>
                  </DetailRow>
                  <DetailRow label={t('media.detail.info.unit')}>{unitName(media.unitId)}</DetailRow>
                  <DetailRow label={t('media.detail.info.folder')}>{media.folder ?? t('media.detail.info.noFolder')}</DetailRow>
                  <DetailRow label={t('media.detail.info.tags')}>{media.tags.length ? media.tags.join(', ') : t('media.detail.info.noTags')}</DetailRow>
                  <DetailRow label={t('media.detail.info.uploadedBy')}>{media.uploadedBy}</DetailRow>
                </DetailList>
              </TabsContent>

              <TabsContent value="outputs">
                <div className="flex flex-col gap-3">
                  <InfoNote tone="info" icon={<IconInfo width={13} height={13} />}>
                    {t('media.detail.outputs.hint')}
                  </InfoNote>
                  {media.outputs.length === 0 ? (
                    <EmptyState compact title={t('media.detail.outputs.empty')} />
                  ) : (
                    <div className="overflow-x-auto rounded-md border border-line">
                      <table className="w-full text-left text-xs">
                        <caption className="sr-only">{t('media.detail.outputs.title')}</caption>
                        <thead className="bg-surface-2 text-2xs uppercase tracking-wider text-ink-3">
                          <tr>
                            <th scope="col" className="px-2.5 py-2 font-semibold">{t('media.detail.outputs.colProfile')}</th>
                            <th scope="col" className="px-2.5 py-2 font-semibold">{t('media.detail.outputs.colResolution')}</th>
                            <th scope="col" className="px-2.5 py-2 font-semibold">{t('media.detail.outputs.colSize')}</th>
                            <th scope="col" className="px-2.5 py-2 font-semibold">{t('media.detail.outputs.colChecksum')}</th>
                            <th scope="col" className="px-2.5 py-2 font-semibold">{t('media.detail.outputs.colStatus')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {media.outputs.map((o) => (
                            <tr key={o.id} className="border-t border-line">
                              <td className="px-2.5 py-2 text-ink">{o.profileName}</td>
                              <td className="px-2.5 py-2 text-ink-2 tnum">
                                {o.width}×{o.height}
                              </td>
                              <td className="px-2.5 py-2 text-ink-2 tnum">{formatBytes(o.sizeBytes)}</td>
                              <td className="max-w-44 px-2.5 py-2 font-mono text-2xs text-ink-3">
                                <span className="block truncate" title={o.checksumSha256}>
                                  {o.checksumSha256.slice(0, 16)}…
                                </span>
                              </td>
                              <td className="px-2.5 py-2">
                                <OutputStatusBadge status={o.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="usage">
                <UsageList usage={usage} />
              </TabsContent>

              {expiryFlag ? (
                <TabsContent value="expiry">
                  <MediaExpiryTab media={media} timezone={timezone} featureEnabled={expiryFlag} canEdit={editPerm.allowed && media.status === 'READY'} />
                </TabsContent>
              ) : null}
            </Tabs>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('media.delete.dialogTitle', { name: media?.name ?? '' })}
        description={t('media.delete.dialogDesc')}
        confirmLabel={t('media.delete.confirm')}
        loading={deleteMut.isPending}
        onConfirm={onConfirmDelete}
      >
        <div className="flex flex-col gap-2">
          {effectiveUsage.length > 0 ? (
            <>
              <Banner tone="warn" icon={<IconCircleAlert width={15} height={15} />} title={t('media.delete.inUseWarning', { places: placesText })}>
                {t('media.delete.inUseDelayed')}
              </Banner>
              <p className="text-xs text-ink-3">{t('media.detail.usage.hint')}</p>
            </>
          ) : (
            <p className="text-xs text-ink-3">{t('media.delete.notInUse')}</p>
          )}
          <p className="flex items-center gap-1.5 text-2xs text-ink-3">
            <IconLock width={11} height={11} aria-hidden="true" /> {t('media.delete.dialogDesc')}
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}
