import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from '@/shared/ui/Dialog';
import { Button } from '@/shared/ui/Button';
import { Field, Input, Select, Textarea } from '@/shared/ui/Field';
import { Banner } from '@/shared/ui/States';
import { t } from '@/shared/i18n';
import { useSessionStore } from '@/shared/auth/session-store';
import { useScope } from '@/shared/hooks/useUnits';
import { useCreatePlaylistMutation } from '../hooks';
import { IconInfo } from '@/shared/ui/icons/status';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { PlaylistInitialMedia } from './PlaylistInitialMedia';
import type { PlaylistItemInput } from '../types';

/** Tạo playlist mới: chọn đơn vị sở hữu trong phạm vi ghi, rồi chuyển sang trình biên tập. */
export function CreatePlaylistDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const user = useSessionStore((s) => s.user);
  const scope = useScope(user);
  const createMut = useCreatePlaylistMutation();

  const writableUnits = useMemo(
    () => scope.units.filter((u) => scope.writableUnitIds.has(u.id)),
    [scope.units, scope.writableUnitIds],
  );

  const [unitId, setUnitId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [initialItems, setInitialItems] = useState<PlaylistItemInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const wasOpen = useRef(false);
  const defaultUnitId = writableUnits.find((u) => u.id === scope.currentUnitId)?.id ?? writableUnits[0]?.id ?? '';

  useEffect(() => {
    // Reset once per opening; query refreshes must preserve the user's draft.
    if (open && !wasOpen.current) {
      setUnitId(defaultUnitId);
      setName('');
      setDescription('');
      setInitialItems([]);
      setError(null);
    }
    wasOpen.current = open;
  }, [open, defaultUnitId]);

  useEffect(() => {
    // Units may finish loading after the user has started typing.
    if (open && !unitId && defaultUnitId) setUnitId(defaultUnitId);
  }, [open, unitId, defaultUnitId]);

  const submit = (): void => {
    if (createMut.isPending) return;
    if (!unitId) {
      setError(t('playlists.create.unit'));
      return;
    }
    if (!name.trim()) {
      setError(t('playlists.create.name'));
      return;
    }
    if (!MOCK_ENABLED && !initialItems.length) {
      setError(t('playlists.create.mediaRequired'));
      return;
    }
    setError(null);
    createMut.mutate(
      { unitId, name: name.trim(), description: description.trim() || null, items: MOCK_ENABLED ? [] : initialItems },
      {
        onSuccess: (pl) => {
          onOpenChange(false);
          navigate(`/playlists/${pl.id}`);
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('playlists.create.title')}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={createMut.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="primary" loading={createMut.isPending} disabled={!MOCK_ENABLED && !initialItems.length} onClick={submit}>
            {t('playlists.create.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t('playlists.create.unit')} htmlFor="pl-new-unit" required>
          <Select id="pl-new-unit" value={unitId} onChange={(e) => { setUnitId(e.target.value); setInitialItems([]); setError(null); }} invalid={Boolean(error) && !unitId}>
            <option value="">—</option>
            {writableUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('playlists.create.name')} htmlFor="pl-new-name" required error={error && !name.trim() ? t('playlists.create.name') : null}>
          <Input
            id="pl-new-name"
            value={name}
            maxLength={80}
            placeholder={t('playlists.create.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
            invalid={Boolean(error) && !name.trim()}
          />
        </Field>
        <Field label={t('playlists.create.description')} htmlFor="pl-new-desc">
          <Textarea id="pl-new-desc" value={description} maxLength={240} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {!MOCK_ENABLED && unitId && <Field label={t('playlists.create.media')} required error={error && name.trim() ? error : null}>
          <PlaylistInitialMedia unitId={unitId} items={initialItems} onChange={setInitialItems} onClose={() => onOpenChange(false)} />
        </Field>}
        <Banner tone="info" icon={<IconInfo width={14} height={14} />}>
          {t('playlists.editor.savedNote')}
        </Banner>
      </div>
    </Dialog>
  );
}
