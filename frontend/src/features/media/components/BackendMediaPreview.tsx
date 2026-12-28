import { useEffect, useRef, useState } from 'react';
import { backendApiRequest } from '@/shared/lib/api';
import { Button } from '@/shared/ui/Button';
import { Banner } from '@/shared/ui/States';

/** Load a processed file only on request; the bearer token stays in the header. */
export function BackendMediaPreview({ mediaId, unitId, type }: { mediaId: string; unitId: string; type: 'IMAGE' | 'VIDEO' }) {
  const [preview, setPreview] = useState<string | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null), objectUrl = useRef<string | null>(null);
  useEffect(() => () => { active.current?.abort(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  const close = () => {
    active.current?.abort(); active.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null; setPreview(null); setLoading(false); setError(null);
  };
  const open = async () => {
    const controller = new AbortController(); active.current = controller; setLoading(true); setError(null);
    try {
      const blob = await backendApiRequest<Blob>(`/media/${encodeURIComponent(mediaId)}/play?unit=${encodeURIComponent(unitId)}`, { responseType: 'blob', signal: controller.signal });
      if (controller.signal.aborted) return;
      objectUrl.current = URL.createObjectURL(blob); setPreview(objectUrl.current);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Không tải được nội dung.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  return <section className="mb-3 space-y-2">
    {!preview && !loading && <Button size="sm" onClick={() => void open()}>Xem tệp đã xử lý</Button>}
    {loading && <p className="text-xs text-ink-3" role="status">Đang tải tệp để xem…</p>}
    {(preview || loading) && <Button size="sm" onClick={close}>{loading ? 'Hủy tải bản xem' : 'Đóng bản xem'}</Button>}
    {error && <Banner tone="warn">{error}</Banner>}
    {preview && (type === 'VIDEO' ? <video controls src={preview} className="max-h-80 w-full rounded-md bg-black" /> : <img src={preview} alt="Bản nội dung đã xử lý" className="max-h-80 w-full rounded-md object-contain" />)}
  </section>;
}
