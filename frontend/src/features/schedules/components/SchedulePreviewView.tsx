import { useMemo, useState } from 'react';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { formatDateTime, fromDatetimeLocalInTz, toDatetimeLocalInTz } from '@/shared/lib/datetime';
import { resolveContent, type ResolveResult, type ScheduleRule } from '@/shared/schedule-engine';
import { buildResolveContext, joinPlaylistsWithMedia, toPlaylistRef, type RawPlaylist, type MediaWithExpiry } from '@/shared/lib/schedule-adapt';
import { StatusBadge, type Tone } from '@/shared/ui/StatusBadge';
import { Field, Input } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/States';
import { IconMonitor } from '@/shared/ui/icons/nav';
import type { ScheduleDto, DefaultContentDto } from '../types';
import type { DeviceDto } from '@/features/devices/types';
import type { MediaDto } from '@/features/media/types';
import type { PlaylistDto } from '@/features/playlists/types';
import { toRule } from '../logic';

const SOURCE_TONE: Record<ResolveResult['reason']['source'], Tone> = {
  TEST_PATTERN: 'accent',
  ANNOUNCEMENT: 'info',
  SCHEDULE: 'ok',
  DEFAULT: 'idle',
  PENDING_INTEGRATION: 'warn',
  NO_CONTENT: 'danger',
};

/** FE-04 — "Nội dung tại thời điểm": chọn mốc giờ (giờ tường đơn vị) → engine trả nội dung từng Box + lý do. */
export function SchedulePreviewView({
  unitId,
  unitName,
  timezone,
  schedules,
  devices,
  playlists,
  media,
  defaultContent,
}: {
  unitId: string;
  unitName: string;
  timezone: string;
  schedules: ScheduleDto[];
  devices: DeviceDto[];
  playlists: PlaylistDto[];
  media: MediaDto[];
  defaultContent: DefaultContentDto | null;
}) {
  const [atLocal, setAtLocal] = useState<string>(() => toDatetimeLocalInTz(new Date(), timezone));
  const [epochMs, setEpochMs] = useState<number>(() => Date.now());

  const rules: ScheduleRule[] = useMemo(() => schedules.filter((s) => s.unitId === unitId).map(toRule), [schedules, unitId]);

  const playlistRefs = useMemo(() => {
    const raw: RawPlaylist[] = playlists.filter((p) => p.unitId === unitId);
    const m: MediaWithExpiry[] = media.map((x) => ({
      id: x.id,
      name: x.name,
      type: x.type,
      durationSec: x.durationSec,
      status: x.status,
      expiry: x.expiry,
    }));
    return joinPlaylistsWithMedia(raw, m).map(toPlaylistRef);
  }, [playlists, media, unitId]);

  const playlistName = useMemo(() => new Map(playlists.map((p) => [p.id, p.name] as const)), [playlists]);
  const mediaName = useMemo(() => new Map(media.map((m) => [m.id, m.name] as const)), [media]);

  const deviceList = useMemo(() => devices.filter((d) => d.unitId === unitId), [devices, unitId]);

  const results = useMemo(() => {
    return deviceList.map((d) => {
      const ctx = buildResolveContext({
        tz: timezone,
        unitId,
        device: { id: d.id, unitId: d.unitId, name: d.name, revoked: d.isRevoked },
        schedules: rules,
        playlists: playlistRefs,
        defaultContent: defaultContent ? { playlistId: defaultContent.playlistId, text: defaultContent.text } : null,
        clockTrusted: true,
      });
      return { device: d, result: resolveContent(ctx, epochMs) };
    });
  }, [deviceList, timezone, unitId, rules, playlistRefs, defaultContent, epochMs]);

  const applyLocal = (v: string): void => {
    setAtLocal(v);
    const iso = fromDatetimeLocalInTz(v, timezone);
    if (iso) setEpochMs(Date.parse(iso));
  };

  const jump = (dateKey: string, hh: number, mm: number): void => {
    const local = `${dateKey}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    applyLocal(local);
  };

  // Mốc biên nhanh theo ngày hôm nay (giờ tường đơn vị) — NT-02: 09:00 / 09:15 / T2 01:59 / T2 02:00 / T2 22:00.
  const todayKey = atLocal.slice(0, 10) || new Date().toISOString().slice(0, 10);
  const nextMondayKey = useMemo(() => {
    const [y = 1970, m = 1, d = 1] = todayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay() === 0 ? 7 : dt.getUTCDay();
    const delta = dow === 1 ? 0 : 8 - dow;
    dt.setUTCDate(dt.getUTCDate() + delta);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }, [todayKey]);

  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div>
        <h2 className="text-sm font-semibold text-ink">{t('schedules.preview.title')}</h2>
        <p className="mt-0.5 max-w-3xl text-xs text-ink-3">{t('schedules.preview.hint')}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('schedules.preview.at')} htmlFor="preview-at" aside={timezone} className="w-64">
          <Input id="preview-at" type="datetime-local" value={atLocal} onChange={(e) => applyLocal(e.target.value)} />
        </Field>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-ink-2">{t('schedules.preview.quick')}</span>
          <div className="flex flex-wrap gap-1">
            <Button size="xs" variant="secondary" onClick={() => jump(todayKey, 9, 0)}>{t('schedules.preview.quick0900')}</Button>
            <Button size="xs" variant="secondary" onClick={() => jump(todayKey, 9, 15)}>{t('schedules.preview.quick0915')}</Button>
            <Button size="xs" variant="secondary" onClick={() => jump(nextMondayKey, 1, 59)}>{t('schedules.preview.quick0159')}</Button>
            <Button size="xs" variant="secondary" onClick={() => jump(nextMondayKey, 2, 0)}>{t('schedules.preview.quick0200')}</Button>
            <Button size="xs" variant="secondary" onClick={() => jump(nextMondayKey, 22, 0)}>{t('schedules.preview.quick2200')}</Button>
          </div>
        </div>
      </div>

      <p className="text-2xs text-ink-3">
        {unitName} · {t('schedules.preview.tzNote', { tz: timezone })} · {formatDateTime(epochMs, timezone)}
      </p>

      {results.length === 0 ? (
        <EmptyState compact icon={<IconMonitor width={18} height={18} />} title={t('schedules.preview.empty')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-2xs text-ink-3">
                <th scope="col" className="py-1.5 pr-3 font-medium">{t('schedules.preview.colDevice')}</th>
                <th scope="col" className="py-1.5 pr-3 font-medium">{t('schedules.preview.colContent')}</th>
                <th scope="col" className="py-1.5 pr-3 font-medium">{t('schedules.preview.colSource')}</th>
                <th scope="col" className="py-1.5 font-medium">{t('schedules.preview.colReason')}</th>
              </tr>
            </thead>
            <tbody>
              {results.map(({ device, result }) => {
                if (device.isRevoked) {
                  return (
                    <tr key={device.id} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3 text-xs text-ink-2">
                        {device.name}
                      </td>
                      <td colSpan={3} className="py-2 text-xs text-ink-3">{t('schedules.preview.none')}</td>
                    </tr>
                  );
                }
                const { reason } = result;
                const tone = SOURCE_TONE[reason.source];
                const isPlaylist = result.kind === 'PLAYLIST';
                const playlistLabel = result.playlistId ? playlistName.get(result.playlistId) ?? result.playlistId : null;
                return (
                  <tr key={device.id} className="border-b border-line/60 align-top">
                    <td className="py-2 pr-3 text-xs">
                      <div className="font-medium text-ink">{device.name}</div>
                      <div className={cx('text-2xs', device.isOnline ? 'text-ok-fg' : 'text-ink-3')}>
                        {device.isOnline ? t('status.online') : t('status.offline')}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-xs text-ink-2">
                      {result.kind === 'NONE' ? (
                        <span className="text-ink-3">{t('common.none')}</span>
                      ) : isPlaylist ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-ink">{playlistLabel}</span>
                          <span className="text-2xs text-ink-3">
                            {t('schedules.preview.mediaList', {
                              count: result.mediaIds.length,
                              names: result.mediaIds.map((id) => mediaName.get(id) ?? id).join(', ') || '—',
                            })}
                          </span>
                          {result.skippedMediaIds.length > 0 ? (
                            <span className="text-2xs text-warn-fg">
                              {t('schedules.preview.skipped', { count: result.skippedMediaIds.length })}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-ink">{result.text ?? '—'}</span>
                          {result.skippedMediaIds.length > 0 ? (
                            <span className="text-2xs text-warn-fg">
                              {t('schedules.preview.skipped', { count: result.skippedMediaIds.length })}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <StatusBadge tone={tone} size="sm">{t(`schedules.preview.source.${reason.source}`)}</StatusBadge>
                    </td>
                    <td className="py-2 text-xs text-ink-2">{t(reason.key, reason.params)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
