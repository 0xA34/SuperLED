import { MOCK_ENABLED } from '@/shared/config/mock';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/ui/Page';
import { Button } from '@/shared/ui/Button';
import { Input, Select, Segmented } from '@/shared/ui/Field';
import { EmptyState, ErrorState, Banner, Skeleton } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { usePermission } from '@/shared/auth/usePermission';
import { useScope } from '@/shared/hooks/useUnits';
import { formatTime } from '@/shared/lib/datetime';
import { useMediaPage } from '../hooks';
import { ServerPagination } from '@/shared/ui/ServerPagination';
import type { SortState } from '@/shared/ui/DataTable';
import { EMPTY_MEDIA_FILTER, type MediaFilter } from '../logic';
import { MediaStorageSummary } from '../components/MediaStorageSummary';
import { MediaCard } from '../components/MediaCard';
import { MediaList } from '../components/MediaList';
import { UploadDialog } from '../components/UploadDialog';
import { MediaDetailDrawer } from '../components/MediaDetailDrawer';
import { IconUpload, IconRefreshCw } from '@/shared/ui/icons/actions';
import { IconGrid, IconRows } from '@/shared/ui/icons/extra';
import { IconSearch } from '@/shared/ui/icons/nav';
import { IconFolder } from '@/shared/ui/icons/nav';
import { IconInfo } from '@/shared/ui/icons/status';

/**
 * FE-03 · BE-07/08 · VH-04 — Thư viện media: lưới/danh sách, lọc thư mục/thẻ/trạng thái/loại/đơn vị + tìm kiếm,
 * thống kê dung lượng theo đơn vị đầu trang, tải lên nhiều tệp có hàng đợi tiến trình riêng.
 */
export default function MediaPage() {
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const uploadPerm = usePermission('media.upload');
  const [filter, setFilterValue] = useState<MediaFilter>(EMPTY_MEDIA_FILTER);
  const [page,setPage] = useState(1); const [sort,setSort] = useState<SortState>(null);
  const scopeKey = [...scope.visibleUnitIds].sort().join(',');
  useEffect(()=>{setPage(1);},[scopeKey]);
  const setFilter = (value:MediaFilter) => {setPage(1);setFilterValue(value);};
  const mediaQ = useMediaPage({page,filter,sort,scope:[...scope.visibleUnitIds].sort()},!scope.isLoading && scope.visibleUnitIds.size>0);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const focusId = params.get('focus');
  const setFocusId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('focus', id); else next.delete('focus');
    setParams(next, { replace: true });
  };

  const nowMs = Date.now();
  const inScope = useMemo(() => mediaQ.data?.media ?? [], [mediaQ.data?.media]);
  const filtered = inScope;
  const facets = mediaQ.data?.facets ?? {folders:[],tags:[]};
  const storage = mediaQ.data?.storage ?? {byUnit:[],totalBytes:0,totalCount:0};
  const unitOptions = scope.units.filter((u) => (mediaQ.data?.unitIds ?? []).includes(u.id));
  const unitName = (id: string): string => scope.units.find((u) => u.id === id)?.name ?? id;
  const selectableIds = useMemo(() => new Set(inScope.filter((m) => m.status === 'READY').map((m) => m.id)), [inScope]);
  const dirty = JSON.stringify(filter) !== JSON.stringify(EMPTY_MEDIA_FILTER);
  const loading = mediaQ.isLoading;

  const updatedAt = mediaQ.dataUpdatedAt ? formatTime(mediaQ.dataUpdatedAt, scope.timezone, true) : null;

  const emptyFiltered = (
    <EmptyState
      icon={<IconFolder width={20} height={20} />}
      title={storage.totalCount === 0 ? t('media.empty.title') : t('media.empty.filtered')}
      description={storage.totalCount === 0 ? t('media.empty.description') : undefined}
      action={
        storage.totalCount === 0 ? (
          <Button variant="primary" size="sm" iconLeft={<IconUpload width={14} height={14} />} lockedReason={uploadPerm.allowed ? null : uploadPerm.reason} onClick={() => setUploadOpen(true)}>
            {t('media.empty.action')}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setFilter(EMPTY_MEDIA_FILTER)}>
            {t('media.empty.clear')}
          </Button>
        )
      }
    />
  );

  return (
    <Page>
      <PageHeader
        title={t('media.title')}
        srs="FE-03 · BE-07/08 · VH-04"
        description={t('media.subtitle')}
        actions={
          <>
            {updatedAt ? <span className="text-2xs text-ink-3 tnum">{t('media.updatedAt', { time: updatedAt })}</span> : null}
            <Button size="sm" variant="secondary" iconLeft={<IconRefreshCw width={14} height={14} />} loading={mediaQ.isFetching && !mediaQ.isLoading} onClick={() => void mediaQ.refetch()}>
              {t('media.refresh')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              iconLeft={<IconUpload width={14} height={14} />}
              lockedReason={uploadPerm.allowed ? null : uploadPerm.reason}
              onClick={() => setUploadOpen(true)}
            >
              {t('media.uploadButton')}
            </Button>
          </>
        }
      />

      {mediaQ.error ? (
        <ErrorState onRetry={() => void mediaQ.refetch()} description={mediaQ.error instanceof Error ? mediaQ.error.message : undefined} title={t('media.errors.loadFailed')} />
      ) : (
        <>
          <MediaStorageSummary byUnit={storage.byUnit} totalBytes={storage.totalBytes} totalCount={storage.totalCount} />

          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-wrap items-end gap-2" role="search" aria-label={t('common.actions.filter')}>
              <div className="relative min-w-48 flex-1 sm:max-w-64">
                <label htmlFor="media-search" className="sr-only">{t('common.actions.search')}</label>
                <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" width={14} height={14} />
                <Input id="media-search" type="search" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} placeholder={t('media.filter.searchPlaceholder')} className="!pl-8" />
              </div>
              <Select aria-label={t('media.filter.folder')} value={filter.folder} onChange={(e) => setFilter({ ...filter, folder: e.target.value })} className="w-36">
                <option value="all">{t('media.filter.folderAll')}</option>
                {facets.folders.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </Select>
              <Select aria-label={t('media.filter.tag')} value={filter.tag} onChange={(e) => setFilter({ ...filter, tag: e.target.value })} className="w-32">
                <option value="all">{t('media.filter.tagAll')}</option>
                {facets.tags.map((tg) => (
                  <option key={tg} value={tg}>{tg}</option>
                ))}
              </Select>
              <Select aria-label={t('media.filter.status')} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as MediaFilter['status'] })} className="w-36">
                <option value="all">{t('media.filter.statusAll')}</option>
                <option value="READY">{t('media.upload.stage.READY')}</option>
                <option value="PROCESSING">{t('media.filter.statusProcessing')}</option>
                <option value="PENDING">{t('media.upload.stage.PENDING')}</option>
                <option value="FAILED">{t('media.upload.stage.FAILED')}</option>
              </Select>
              <Select aria-label={t('media.filter.type')} value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value as MediaFilter['type'] })} className="w-28">
                <option value="all">{t('media.filter.typeAll')}</option>
                <option value="VIDEO">{t('media.type.VIDEO')}</option>
                <option value="IMAGE">{t('media.type.IMAGE')}</option>
              </Select>
              <Select aria-label={t('media.filter.unit')} value={filter.unitId} onChange={(e) => setFilter({ ...filter, unitId: e.target.value })} className="w-40">
                <option value="all">{t('media.filter.unitAll')}</option>
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
              {dirty ? (
                <Button size="sm" variant="ghost" onClick={() => setFilter(EMPTY_MEDIA_FILTER)}>
                  {t('media.filter.reset')}
                </Button>
              ) : null}
            </div>

            <Segmented
              label={t('media.view.label')}
              value={view}
              onChange={setView}
              options={[
                { value: 'grid', label: t('media.view.grid'), icon: <IconGrid width={13} height={13} aria-hidden="true" /> },
                { value: 'list', label: t('media.view.list'), icon: <IconRows width={13} height={13} aria-hidden="true" /> },
              ]}
            />
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="panel flex flex-col gap-2 p-3">
                  <Skeleton className="aspect-video w-full" />
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-2.5 w-1/2" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="panel">{emptyFiltered}</div>
          ) : view === 'grid' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((m) => (
                <MediaCard key={m.id} media={m} unitName={unitName} nowMs={nowMs} selectable={selectableIds.has(m.id)} onOpen={() => setFocusId(m.id)} onDelete={() => setFocusId(m.id)} />
              ))}
            </div>
          ) : (
            <MediaList media={filtered} unitName={unitName} nowMs={nowMs} timezone={scope.timezone} onOpen={(m) => setFocusId(m.id)} selectableIds={selectableIds} empty={emptyFiltered} sort={sort} onSortChange={(value)=>{setPage(1);setSort(value);}} />
          )}

          {mediaQ.data && <ServerPagination page={page} total={mediaQ.data.total} pageSize={mediaQ.data.pageSize} onPageChange={setPage}/>}

          {MOCK_ENABLED && <Banner tone="idle" icon={<IconInfo width={14} height={14} />}>
            {t('media.simulate.corruptHint')}
          </Banner>}
        </>
      )}

      <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
      <MediaDetailDrawer mediaId={focusId} onClose={() => setFocusId(null)} />
    </Page>
  );
}
