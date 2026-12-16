import { useMemo, useState } from 'react';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input, Select } from '@/shared/ui/Field';
import { EmptyState, ErrorState, Banner, Skeleton } from '@/shared/ui/States';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { FilterChip } from '@/shared/ui/Page';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useScope } from '@/shared/hooks/useUnits';
import { useMediaQuery } from '@/features/media/hooks';
import { ApiError } from '@/shared/lib/api';
import { useDeletePlaylistMutation, usePlaylistsQuery } from '../hooks';
import { PlaylistCard } from '../components/PlaylistCard';
import { CreatePlaylistDialog } from '../components/CreatePlaylistDialog';
import { IconPlus, IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconSearch } from '@/shared/ui/icons/nav';
import { IconListMusic } from '@/shared/ui/icons/nav';
import { IconTriangleAlert } from '@/shared/ui/icons/status';
import type { PlaylistDto } from '../types';

/**
 * BE-09 — Danh sách playlist: lọc theo đơn vị, tìm kiếm, thẻ hiển thị tổng thời lượng, cảnh báo hạn,
 * "đang được N bản phát hành dùng". Xóa playlist đang được lịch dùng → chặn + liệt kê lịch (409).
 */
export default function PlaylistsPage() {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const playlistsQ = usePlaylistsQuery();
  const mediaQ = useMediaQuery();
  const managePerm = usePermission('playlists.manage');
  const deleteMut = useDeletePlaylistMutation();

  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlaylistDto | null>(null);
  const [deleteBlocked, setDeleteBlocked] = useState<{ schedules: { id: string; title: string }[]; usedAsDefault: boolean } | null>(null);

  const all = useMemo(() => playlistsQ.data?.playlists ?? [], [playlistsQ.data]);
  const metaById = useMemo(() => new Map((playlistsQ.data?.meta ?? []).map((m) => [m.id, m])), [playlistsQ.data]);
  const mediaById = useMemo(() => new Map((mediaQ.data?.media ?? []).map((m) => [m.id, m])), [mediaQ.data]);
  const unitName = (id: string): string => scope.units.find((u) => u.id === id)?.name ?? id;

  const inScope = useMemo(() => all.filter((p) => scope.visibleUnitIds.has(p.unitId)), [all, scope.visibleUnitIds]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inScope
      .filter((p) => (unitFilter ? p.unitId === unitFilter : true))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [inScope, search, unitFilter]);

  const unitOptions = useMemo(() => scope.units.filter((u) => inScope.some((p) => p.unitId === u.id)), [scope.units, inScope]);
  const dirty = search.trim() !== '' || unitFilter !== '';
  const loading = playlistsQ.isLoading || mediaQ.isLoading;
  const error = playlistsQ.error;

  const onConfirmDelete = (): void => {
    if (!deleteTarget) return;
    deleteMut.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        setDeleteBlocked(null);
      },
      onError: (err: Error) => {
        if (err instanceof ApiError && err.status === 409 && err.code === 'PLAYLIST_IN_USE') {
          const details = (err.details ?? {}) as { schedules?: { id: string; title: string }[]; usedAsDefault?: boolean };
          setDeleteBlocked({ schedules: details.schedules ?? [], usedAsDefault: Boolean(details.usedAsDefault) });
        } else {
          setDeleteTarget(null);
        }
      },
    });
  };

  return (
    <Page>
      <PageHeader
        title={t('playlists.title')}
        srs="BE-09"
        description={t('playlists.subtitle')}
        actions={
          <>
            <Button size="sm" variant="secondary" iconLeft={<IconRefreshCw width={14} height={14} />} loading={playlistsQ.isFetching && !playlistsQ.isLoading} onClick={() => void playlistsQ.refetch()}>
              {t('playlists.refresh')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              iconLeft={<IconPlus width={14} height={14} />}
              lockedReason={managePerm.allowed ? null : managePerm.reason}
              onClick={() => setCreateOpen(true)}
            >
              {t('playlists.createButton')}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-2">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">{t('playlists.searchPlaceholder')}</span>
          <IconSearch width={14} height={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('playlists.searchPlaceholder')}
            className="pl-8"
            aria-label={t('playlists.searchPlaceholder')}
          />
        </label>
        <label className="min-w-[200px]">
          <span className="sr-only">{t('playlists.unitFilter')}</span>
          <Select value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} aria-label={t('playlists.unitFilter')}>
            <option value="">{t('playlists.unitAll')}</option>
            {unitOptions.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </Select>
        </label>
        {dirty ? (
          <FilterChip active={false} onClick={() => { setSearch(''); setUnitFilter(''); }}>
            {t('common.actions.clearFilter')}
          </FilterChip>
        ) : null}
        <span className="ml-auto text-2xs text-ink-3 tnum">{t('playlists.count', { count: visible.length })}</span>
      </div>

      {error ? (
        <ErrorState onRetry={() => void playlistsQ.refetch()} description={error instanceof Error ? error.message : undefined} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="panel flex flex-col gap-3 p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-7 w-24 self-end" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<IconListMusic width={20} height={20} />}
          title={inScope.length === 0 ? t('playlists.empty.title') : t('playlists.empty.filtered')}
          description={inScope.length === 0 ? t('playlists.empty.description') : undefined}
          action={
            inScope.length === 0 ? (
              <Button variant="primary" size="sm" iconLeft={<IconPlus width={14} height={14} />} lockedReason={managePerm.allowed ? null : managePerm.reason} onClick={() => setCreateOpen(true)}>
                {t('playlists.empty.action')}
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => { setSearch(''); setUnitFilter(''); }}>
                {t('playlists.empty.clear')}
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <PlaylistCard
              key={p.id}
              playlist={p}
              meta={metaById.get(p.id)}
              unitName={unitName(p.unitId)}
              mediaById={mediaById}
              canManage={managePerm.allowed}
              lockedReason={managePerm.allowed ? null : managePerm.reason}
              onDelete={() => {
                setDeleteBlocked(null);
                setDeleteTarget(p);
              }}
            />
          ))}
        </div>
      )}

      <CreatePlaylistDialog open={createOpen} onOpenChange={setCreateOpen} />

      <ConfirmDialog
        open={Boolean(deleteTarget) && !deleteBlocked}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? t('playlists.delete.title', { name: deleteTarget.name }) : ''}
        description={t('playlists.delete.description')}
        confirmLabel={t('common.actions.delete')}
        tone="danger"
        loading={deleteMut.isPending}
        onConfirm={onConfirmDelete}
      />

      {deleteBlocked && deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={() => {
            setDeleteBlocked(null);
            setDeleteTarget(null);
          }}
          title={t('playlists.delete.blockedTitle')}
          description={t('playlists.delete.title', { name: deleteTarget.name })}
          confirmLabel={t('common.actions.close')}
          tone="primary"
          onConfirm={() => {
            setDeleteBlocked(null);
            setDeleteTarget(null);
          }}
        >
          <Banner tone="warn" icon={<IconTriangleAlert width={15} height={15} />}>
            <p className="font-medium">{t('playlists.delete.blockedSchedules')}</p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {deleteBlocked.schedules.map((s) => (
                <li key={s.id}>{s.title}</li>
              ))}
            </ul>
            {deleteBlocked.usedAsDefault ? <p className="mt-1 text-xs">{t('playlists.delete.blockedDefault')}</p> : null}
          </Banner>
        </ConfirmDialog>
      ) : null}
    </Page>
  );
}
