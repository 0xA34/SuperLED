import { useEffect, useMemo, useState } from 'react';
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUnitId(scope.currentUnitId ?? writableUnits[0]?.id ?? '');
    setName('');
    setDescription('');
    setError(null);
  }, [open, scope.currentUnitId, writableUnits]);

  const submit = (): void => {
    if (!unitId) {
      setError(t('playlists.create.unit'));
      return;
    }
    if (!name.trim()) {
      setError(t('playlists.create.name'));
      return;
    }
    setError(null);
    createMut.mutate(
      { unitId, name: name.trim(), description: description.trim() || null, items: [] },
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
          <Button variant="primary" loading={createMut.isPending} onClick={submit}>
            {t('playlists.create.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t('playlists.create.unit')} htmlFor="pl-new-unit" required>
          <Select id="pl-new-unit" value={unitId} onChange={(e) => setUnitId(e.target.value)} invalid={Boolean(error) && !unitId}>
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
        <Banner tone="info" icon={<IconInfo width={14} height={14} />}>
          {t('playlists.editor.savedNote')}
        </Banner>
      </div>
    </Dialog>
  );
}
