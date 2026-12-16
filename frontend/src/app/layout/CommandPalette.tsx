import { useEffect, useMemo, useRef, useState } from 'react';
import * as RDialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/lib/api';
import { t } from '@/shared/i18n';
import { cx } from '@/shared/lib/cx';
import { z } from 'zod';
import { usePaletteStore } from './palette-store';
import { useVisibleNav } from './useVisibleNav';
import { Icon, type IconName } from '@/shared/ui/icons';
import { IconSearch } from '@/shared/ui/icons/nav';
import { Spinner } from '@/shared/ui/States';
import { useReturnFocus } from '@/shared/ui/useReturnFocus';

const searchResultSchema = z.object({
  devices: z.array(z.object({ id: z.string(), name: z.string(), sub: z.string() })),
  media: z.array(z.object({ id: z.string(), name: z.string(), sub: z.string() })),
  schedules: z.array(z.object({ id: z.string(), name: z.string(), sub: z.string() })),
});
type SearchResult = z.infer<typeof searchResultSchema>;

interface PaletteEntry {
  id: string;
  group: string;
  title: string;
  sub?: string;
  icon: IconName;
  to: string;
}

/**
 * Command palette (Ctrl/Cmd+K): tìm nhanh trang, thiết bị, media, lịch.
 * Điều hướng bàn phím: ↑ ↓ chọn, Enter mở, Esc đóng.
 */
export function CommandPalette() {
  const open = usePaletteStore((s) => s.open);
  const setOpen = usePaletteStore((s) => s.setOpen);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const focusHandlers = useReturnFocus();
  const [q, setQ] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const { sections } = useVisibleNav();

  const { data, isFetching } = useQuery({
    queryKey: ['palette-search', q],
    enabled: open && q.trim().length >= 2,
    staleTime: 10_000,
    queryFn: async () => searchResultSchema.parse(await api.get<unknown>(`/search?q=${encodeURIComponent(q.trim())}`)),
  });

  useEffect(() => {
    if (open) {
      setQ('');
      setActiveIndex(0);
      // Focus sau khi Radix mount nội dung.
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const pageEntries: PaletteEntry[] = sections
      .flatMap((s) => s.items)
      .filter((item) => !q.trim() || t(item.labelKey).toLowerCase().includes(q.trim().toLowerCase()))
      .map((item) => ({
        id: `page:${item.path}`,
        group: t('palette.groupPages'),
        title: t(item.labelKey),
        icon: item.icon,
        to: item.path,
      }));
    if (q.trim().length < 2) return pageEntries;
    const res: SearchResult | undefined = data;
    const deviceEntries: PaletteEntry[] = (res?.devices ?? []).map((d) => ({
      id: `dev:${d.id}`,
      group: t('palette.groupDevices'),
      title: d.name,
      sub: d.sub,
      icon: 'monitor',
      to: `/devices?focus=${encodeURIComponent(d.id)}`,
    }));
    const mediaEntries: PaletteEntry[] = (res?.media ?? []).map((m) => ({
      id: `med:${m.id}`,
      group: t('palette.groupMedia'),
      title: m.name,
      sub: m.sub,
      icon: 'folder',
      to: `/media?focus=${encodeURIComponent(m.id)}`,
    }));
    const scheduleEntries: PaletteEntry[] = (res?.schedules ?? []).map((s) => ({
      id: `sch:${s.id}`,
      group: t('palette.groupSchedules'),
      title: s.name,
      sub: s.sub,
      icon: 'calendarClock',
      to: `/schedules?focus=${encodeURIComponent(s.id)}`,
    }));
    return [...pageEntries, ...deviceEntries, ...mediaEntries, ...scheduleEntries];
  }, [q, data, sections]);

  useEffect(() => {
    setActiveIndex(0);
  }, [entries.length, q]);

  const go = (entry: PaletteEntry | undefined): void => {
    if (!entry) return;
    setOpen(false);
    navigate(entry.to);
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(entries.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(entries[activeIndex]);
    }
  };

  // Gom nhóm hiển thị
  const grouped = useMemo(() => {
    const map = new Map<string, { entry: PaletteEntry; index: number }[]>();
    entries.forEach((entry, index) => {
      const list = map.get(entry.group) ?? [];
      list.push({ entry, index });
      map.set(entry.group, list);
    });
    return [...map.entries()];
  }, [entries]);

  return (
    <RDialog.Root open={open} onOpenChange={setOpen}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-[var(--z-modal)] bg-[var(--scrim)]" />
        <RDialog.Content
          {...focusHandlers}
          aria-describedby={undefined}
          aria-label={t('palette.title')}
          className="fixed left-1/2 top-[12vh] z-[var(--z-modal)] flex max-h-[70vh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-pop focus:outline-none"
        >
          <RDialog.Title className="sr-only">{t('palette.title')}</RDialog.Title>
          <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
            <IconSearch className="shrink-0 text-ink-3" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('palette.placeholder')}
              aria-label={t('palette.placeholder')}
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-options"
              aria-autocomplete="list"
              aria-activedescendant={entries[activeIndex] ? `palette-opt-${entries[activeIndex].id}` : undefined}
              className="h-7 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-3"
              autoComplete="off"
              spellCheck={false}
            />
            {isFetching ? <Spinner label="" /> : <kbd>Esc</kbd>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" id="palette-options" aria-label={t('palette.title')}>
            {q.trim().length === 1 ? <p className="px-3 py-6 text-center text-xs text-ink-3">{t('palette.minChars')}</p> : null}
            {q.trim().length >= 2 && entries.length === 0 && !isFetching ? (
              <p className="px-3 py-6 text-center text-xs text-ink-3">{t('palette.noResults', { q: q.trim() })}</p>
            ) : null}
            {grouped.map(([group, items]) => (
              <div key={group} className="mb-1.5">
                <p className="label-caps px-2.5 pb-1 pt-1.5">{group}</p>
                {items.map(({ entry, index }) => (
                  <div
                    key={entry.id}
                    id={`palette-opt-${entry.id}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => go(entry)}
                    className={cx(
                      'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm',
                      index === activeIndex ? 'bg-accent-soft text-accent-text' : 'text-ink',
                    )}
                  >
                    <Icon name={entry.icon} width={15} height={15} className="shrink-0 opacity-80" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{entry.title}</span>
                      {entry.sub ? <span className="block truncate text-2xs text-ink-3">{entry.sub}</span> : null}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="border-t border-line px-3.5 py-1.5 text-2xs text-ink-3">{t('palette.hint')}</div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
