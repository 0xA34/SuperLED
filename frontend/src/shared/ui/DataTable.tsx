import { useMemo, useState, type ReactNode } from 'react';
import { cx } from '@/shared/lib/cx';
import { t } from '@/shared/i18n';
import { TableSkeleton } from './States';
import { ErrorState } from './States';
import { IconChevronsUpDown, IconChevronDown } from './icons/actions';
import { Button } from './Button';

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** Hàm render ô; nhận row + chỉ số. */
  cell: (row: T) => ReactNode;
  /** Giá trị sắp xếp. Nếu có, cột cho phép sắp xếp. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right' | 'center';
  width?: string;
  className?: string;
  /** Ẩn trên màn hẹp. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null;

const HIDE: Record<string, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  /** Vùng bảng cuộn ngang khi hẹp. */
  minWidth?: number;
  /** Bật chọn dòng (checkbox) — trả về id đã chọn. */
  selectable?: boolean;
  selectedIds?: string[];
  onSelectedChange?: (ids: string[]) => void;
  /** Phân trang phía client (nếu dữ liệu đã tải đủ). */
  paginate?: boolean;
  defaultPageSize?: number;
  caption?: string;
  density?: 'normal' | 'comfortable';
  serverSort?: SortState;
  onServerSortChange?: (sort: SortState) => void;
}

/** Bảng dữ liệu có sắp xếp, chọn dòng, phân trang, đủ 4 trạng thái loading/empty/error/data. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  error,
  onRetry,
  onRowClick,
  empty,
  minWidth = 720,
  selectable = false,
  selectedIds,
  onSelectedChange,
  paginate = false,
  defaultPageSize = 15,
  caption,
  density = 'normal',
  serverSort, onServerSortChange,
}: DataTableProps<T>) {
  const [localSort, setLocalSort] = useState<SortState>(null);
  const sort = onServerSortChange ? serverSort ?? null : localSort;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const sorted = useMemo(() => {
    if (!sort || onServerSortChange) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), 'vi') * dir;
    });
  }, [rows, sort, columns, onServerSortChange]);

  const totalPages = paginate ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);
  const visible = paginate ? sorted.slice((safePage - 1) * pageSize, safePage * pageSize) : sorted;

  const toggleSort = (key: string): void => {
    const next: SortState = !sort || sort.key !== key ? {key,dir:'asc'} : sort.dir === 'asc' ? {key,dir:'desc'} : null;
    if(onServerSortChange) onServerSortChange(next); else setLocalSort(next);
  };

  const allSelected = selectable && visible.length > 0 && visible.every((r) => selectedIds?.includes(rowKey(r)));
  const toggleAll = (): void => {
    if (!onSelectedChange || !selectedIds) return;
    const visibleIds = visible.map(rowKey);
    if (allSelected) onSelectedChange(selectedIds.filter((id) => !visibleIds.includes(id)));
    else onSelectedChange([...new Set([...selectedIds, ...visibleIds])]);
  };
  const toggleRow = (id: string): void => {
    if (!onSelectedChange || !selectedIds) return;
    onSelectedChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };

  const pad = density === 'comfortable' ? 'px-3 py-3' : 'px-3 py-2';
  const alignCls = (a?: string): string => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

  return (
    <div className="panel overflow-hidden">
      {loading ? (
        <TableSkeleton rows={6} cols={Math.min(columns.length + (selectable ? 1 : 0), 6)} />
      ) : error ? (
        <ErrorState compact onRetry={onRetry} error={error} />
      ) : rows.length === 0 ? (
        <div>{empty ?? t('common.table.noRows')}</div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm" style={{ minWidth }}>
              {caption ? <caption className="sr-only">{caption}</caption> : null}
              <thead>
                <tr className="border-b border-line bg-surface-2/60">
                  {selectable ? (
                    <th scope="col" className="w-9 px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={t('common.table.selectAll')}
                        checked={allSelected}
                        onChange={toggleAll}
                        className="h-3.5 w-3.5 accent-[var(--accent)]"
                      />
                    </th>
                  ) : null}
                  {columns.map((col) => {
                    const active = sort?.key === col.key;
                    const sortable = Boolean(col.sortValue);
                    return (
                      <th
                        key={col.key}
                        scope="col"
                        style={col.width ? { width: col.width } : undefined}
                        aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : sortable ? 'none' : undefined}
                        className={cx(
                          'whitespace-nowrap px-3 py-2 text-2xs font-semibold uppercase tracking-wider text-ink-3',
                          alignCls(col.align),
                          col.hideBelow && HIDE[col.hideBelow],
                        )}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className={cx(
                              'group inline-flex items-center gap-1 rounded-xs uppercase tracking-wider outline-none transition-colors hover:text-ink focus-visible:text-ink',
                              col.align === 'right' && 'flex-row-reverse',
                              active && 'text-accent-text',
                            )}
                            title={sort?.dir === 'asc' && active ? t('common.table.sortDesc') : t('common.table.sortAsc')}
                          >
                            {col.header}
                            {active ? (
                              <IconChevronDown
                                width={12}
                                height={12}
                                className={cx('transition-transform duration-[var(--dur-1)]', sort?.dir === 'asc' && 'rotate-180')}
                              />
                            ) : (
                              <IconChevronsUpDown width={12} height={12} className="opacity-40 group-hover:opacity-80" />
                            )}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const id = rowKey(row);
                  const selected = selectedIds?.includes(id) ?? false;
                  return (
                    <tr
                      key={id}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                      }
                      aria-selected={selectable ? selected : undefined}
                      className={cx(
                        'border-b border-line/60 last:border-b-0',
                        onRowClick && 'cursor-pointer transition-colors duration-[var(--dur-1)] hover:bg-surface-2/70',
                        selected && 'bg-accent-soft/40',
                      )}
                    >
                      {selectable ? (
                        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={t('common.table.selectRow')}
                            checked={selected}
                            onChange={() => toggleRow(id)}
                            className="h-3.5 w-3.5 accent-[var(--accent)]"
                          />
                        </td>
                      ) : null}
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cx(pad, alignCls(col.align), col.className, col.hideBelow && HIDE[col.hideBelow])}
                        >
                          {col.cell(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {paginate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-ink-3">
              <span className="tnum">
                {t('common.pagination.range', {
                  from: sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1,
                  to: Math.min(safePage * pageSize, sorted.length),
                  total: sorted.length,
                })}
              </span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5">
                  <span className="hidden sm:inline">{t('common.pagination.rowsPerPage')}</span>
                  <select
                    aria-label={t('common.pagination.rowsPerPage')}
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-7 rounded-sm border border-line bg-inset px-1.5 text-xs text-ink"
                  >
                    {[10, 15, 25, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <Button size="xs" variant="ghost" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} aria-label={t('common.pagination.prev')}>
                  ‹
                </Button>
                <span className="tnum">
                  {t('common.pagination.page', { page: safePage, total: totalPages })}
                </span>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  aria-label={t('common.pagination.next')}
                >
                  ›
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
