import { useEffect, useState } from 'react';
import { ServerPagination } from '@/shared/ui/ServerPagination';
import { useAuditQuery } from '../hooks';
import type { AuditEntryDto } from '../types';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { t } from '@/shared/i18n';
import { formatDateTimeShort, fromDatetimeLocalInTz } from '@/shared/lib/datetime';
import { DataTable, type SortState, type Column } from '@/shared/ui/DataTable';
import { Drawer, DetailRow } from '@/shared/ui/Drawer';
import { ResultBadge } from '@/shared/ui/WorkflowBadges';
import { Input, Select } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/States';
import { Page, PageHeader } from '@/shared/ui/Page';

/** BE-10: bộ lọc hiển thị trên tập sự kiện đã được server giới hạn phạm vi. */
export default function AuditLogPage() {
  const user = useSessionStore((s) => s.user); const scope = useScope(user);
  const [search, setSearch] = useState(''); const [unit, setUnit] = useState(''); const [action, setAction] = useState(''); const [result, setResult] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [selected, setSelected] = useState<AuditEntryDto | null>(null);
  const [page,setPage] = useState(1); const [sort,setSort] = useState<SortState>(null);
  const scopeKey = [...scope.visibleUnitIds].sort().join(',');
  useEffect(()=>{setPage(1);},[scopeKey]);
  const q = useAuditQuery({page,sort:sort?.dir??'',scope:[...scope.visibleUnitIds].sort(),unit,action,result,search,from:fromDatetimeLocalInTz(from,scope.timezone)??'',to:fromDatetimeLocalInTz(to,scope.timezone)??''},!scope.isLoading && scope.visibleUnitIds.size>0);
  const rows = q.data?.entries ?? [];
  const unitName = (id: string) => scope.units.find((u) => u.id === id)?.name ?? id;
  const cols: Column<AuditEntryDto>[] = [
    { key: 'time', header: t('audit.time'), cell: (e) => formatDateTimeShort(e.at, scope.timezone), sortValue: (e) => e.at },
    { key: 'actor', header: t('audit.actor'), cell: (e) => e.actorName }, { key: 'unit', header: t('audit.unit'), cell: (e) => unitName(e.unitId) },
    { key: 'action', header: t('audit.action'), cell: (e) => e.action }, { key: 'target', header: t('audit.target'), cell: (e) => e.targetName },
    { key: 'result', header: t('audit.result'), cell: (e) => <ResultBadge result={e.result} /> },
    { key: 'detail', header: '', cell: (e) => <Button size="xs" onClick={() => setSelected(e)}>{t('audit.open')}</Button> },
  ];
  return <Page><PageHeader title={t('audit.title')} description={t('audit.description')} srs="BE-10" />
    <div className="flex flex-wrap gap-2"><Input aria-label={t('audit.search')} placeholder={t('audit.search')} value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
      <Select aria-label={t('audit.unit')} value={unit} onChange={(e) => { setPage(1); setUnit(e.target.value); }}><option value="">{t('audit.allUnits')}</option>{scope.units.filter((u) => scope.visibleUnitIds.has(u.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
      <Select aria-label={t('audit.action')} value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }}><option value="">{t('audit.allActions')}</option>{(q.data?.actions ?? []).map((v) => <option key={v}>{v}</option>)}</Select>
      <Select aria-label={t('audit.result')} value={result} onChange={(e) => { setPage(1); setResult(e.target.value); }}><option value="">{t('audit.allResults')}</option>{(['SUCCESS','FAILURE','DENIED'] as const).map((v) => <option key={v} value={v}>{t(`status.${v.toLowerCase()}`)}</option>)}</Select>
      <label>{t('audit.from')} <Input type="datetime-local" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></label><label>{t('audit.to')} <Input type="datetime-local" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} /></label></div>
    <DataTable columns={cols} rows={rows} serverSort={sort} onServerSortChange={(value)=>{setPage(1);setSort(value);}} rowKey={(e) => e.id} loading={q.isLoading || scope.isLoading} error={q.error || scope.error} onRetry={() => { void q.refetch(); scope.refetch(); }} empty={<EmptyState title={t('audit.empty')} />} />
    {q.data && <ServerPagination page={page} total={q.data.total} pageSize={q.data.pageSize} onPageChange={setPage} />}
    <Drawer open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null); }} title={t('audit.details')}>{selected && <dl><DetailRow label={t('audit.time')}>{formatDateTimeShort(selected.at, scope.timezone)}</DetailRow><DetailRow label={t('audit.actor')}>{selected.actorName}</DetailRow><DetailRow label={t('audit.unit')}>{unitName(selected.unitId)}</DetailRow><DetailRow label={t('audit.action')}>{selected.action}</DetailRow><DetailRow label={t('audit.target')}>{selected.targetName}</DetailRow><DetailRow label={t('audit.result')}><ResultBadge result={selected.result} /></DetailRow><DetailRow label={t('audit.details')}>{selected.detail ?? t('audit.noDetails')}</DetailRow></dl>}</Drawer>
  </Page>;
}
