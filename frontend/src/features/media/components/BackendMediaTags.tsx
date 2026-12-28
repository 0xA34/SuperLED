import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateMediaTag } from '../api';
import { Input } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { toast } from '@/shared/ui/toast-store';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';

export function BackendMediaTags({ mediaId, tags, canEdit }: { mediaId: string; tags: string[]; canEdit: boolean }) {
  const original = tags.join(', '), [text, setText] = useState(original), qc = useQueryClient();
  const save = useMutation({ mutationFn: () => updateMediaTag(mediaId, text),
    onSuccess: () => { toast.ok('Đã lưu thẻ nội dung'); void qc.invalidateQueries({ queryKey: ['media'] }); invalidateBackendPlans(qc); },
    onError: (error: Error) => toast.error('Không lưu được thẻ nội dung', error.message),
  });
  return <div className="mt-3 space-y-2">
    <label className="block text-sm">Thẻ nội dung<Input value={text} disabled={!canEdit || save.isPending} onChange={e => setText(e.target.value)} placeholder="Ngăn cách các thẻ bằng dấu phẩy" /></label>
    <Button size="sm" disabled={!canEdit || text.trim() === original} loading={save.isPending} onClick={() => save.mutate()}>Lưu thẻ</Button>
  </div>;
}
