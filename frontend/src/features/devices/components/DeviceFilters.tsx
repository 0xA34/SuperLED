import { t } from '@/shared/i18n';
import { Input, Select } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { IconSearch } from '@/shared/ui/icons/nav';
import type { DeviceFilter } from '../logic';
import type { Unit } from '@/shared/types/domain';

/** Thanh lọc danh sách thiết bị: tìm kiếm + trạng thái + đơn vị + xóa bộ lọc (FE-02). */
export function DeviceFilters({
  filter,
  onChange,
  units,
}: {
  filter: DeviceFilter;
  onChange: (next: DeviceFilter) => void;
  units: Unit[];
}) {
  const dirty = filter.search !== '' || filter.status !== 'all' || filter.unitId !== 'all';
  return (
    <div className="flex flex-wrap items-end gap-2" role="search" aria-label={t('common.actions.filter')}>
      <div className="relative min-w-52 flex-1 sm:max-w-72">
        <label htmlFor="device-search" className="sr-only">
          {t('common.actions.search')}
        </label>
        <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" width={14} height={14} />
        <Input
          id="device-search"
          type="search"
          value={filter.search}
          onChange={(e) => onChange({ ...filter, search: e.target.value })}
          placeholder={t('devices.filter.searchPlaceholder')}
          className="!pl-8"
        />
      </div>
      <div className="w-44">
        <label htmlFor="device-status" className="sr-only">
          {t('devices.filter.statusLabel')}
        </label>
        <Select
          id="device-status"
          value={filter.status}
          onChange={(e) => onChange({ ...filter, status: e.target.value as DeviceFilter['status'] })}
          aria-label={t('devices.filter.statusLabel')}
        >
          <option value="all">{t('devices.filter.statusAll')}</option>
          <option value="online">{t('status.online')}</option>
          <option value="offline">{t('status.offline')}</option>
          <option value="revoked">{t('devices.revoke.revokedBadge')}</option>
        </Select>
      </div>
      <div className="w-56">
        <label htmlFor="device-unit" className="sr-only">
          {t('devices.filter.unitLabel')}
        </label>
        <Select
          id="device-unit"
          value={filter.unitId}
          onChange={(e) => onChange({ ...filter, unitId: e.target.value })}
          aria-label={t('devices.filter.unitLabel')}
        >
          <option value="all">{t('devices.filter.unitAll')}</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </div>
      {dirty ? (
        <Button size="sm" variant="ghost" onClick={() => onChange({ search: '', status: 'all', unitId: 'all' })}>
          {t('devices.filter.reset')}
        </Button>
      ) : null}
    </div>
  );
}
