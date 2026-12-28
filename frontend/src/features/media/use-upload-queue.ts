import { useCallback, useMemo, useRef, useState } from 'react';
import { uploadMedia, deleteMedia, updateMediaTag } from './api';
import { useQueryClient } from '@tanstack/react-query';
import { MOCK_ENABLED } from '@/shared/config/mock';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';
import { useMediaQuery } from './hooks';
import { validateUploadFile } from '@/shared/lib/upload';
import { ApiError } from '@/shared/lib/api';
import type { MediaDto } from './types';
import type { MediaJobDto } from './types';

export type UploadStage = 'UPLOADING' | 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

/** Dòng nội bộ của hàng đợi tải lên. */
interface QueueRow {
  id: string;
  file: File;
  /** 'UPLOADING' khi đang gửi; 'UPLOAD_FAILED' khi lỗi mạng/máy chủ. */
  phase: 'UPLOADING' | 'UPLOAD_FAILED';
  uploadPercent: number;
  mediaId: string | null;
  localError: string | null;
  started: boolean;
  metadataOnly: boolean;
}

/** Dòng đã suy ra trạng thái hiển thị (kết hợp tiến trình server + hàng đợi FFmpeg mô phỏng). */
export interface UploadRow {
  waitingToUpload?: boolean;
  id: string;
  file: File;
  stage: UploadStage;
  percent: number;
  /** Mã lý do lỗi (CORRUPT_FILE/EMPTY_FILE/TRANSCODE_FAILED/NETWORK) để dịch. */
  reason: string | null;
  errorMessage: string | null;
}

export interface InvalidPick {
  name: string;
  reasonKey: 'media.upload.invalidType' | 'media.upload.invalidList';
}

function stageOfServerMedia(m: MediaDto, job: MediaJobDto | undefined): Pick<UploadRow, 'stage' | 'percent' | 'reason' | 'errorMessage'> {
  if (m.status === 'PENDING') return { stage: 'PENDING', percent: 0, reason: null, errorMessage: null };
  if (m.status === 'PROCESSING') return { stage: 'PROCESSING', percent: job?.progress ?? 0, reason: null, errorMessage: null };
  if (m.status === 'READY') return { stage: 'READY', percent: 100, reason: null, errorMessage: null };
  return { stage: 'FAILED', percent: 0, reason: MOCK_ENABLED ? m.failureReason ?? 'TRANSCODE_FAILED' : 'TRANSCODE_FAILED', errorMessage: MOCK_ENABLED ? null : m.failureReason ?? null };
}

/**
 * Quản lý hàng đợi tải lên (FE-03): mỗi tệp một tiến trình/kết quả độc lập.
 * - Kiểm tra định dạng ngay khi chọn (nêu tên tệp sai).
 * - Tải từng tệp bằng một request riêng; tiến trình chuyển mã đọc từ server (poll useMediaQuery).
 */
export function useUploadQueue() {
  const qc = useQueryClient();
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [invalid, setInvalid] = useState<InvalidPick[]>([]);
  const mediaQ = useMediaQuery();
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>());
  const seq = useRef(0);
  const inFlight = useRef(new Set<string>());

  const mediaById = useMemo(() => new Map((mediaQ.data?.media ?? []).map((m) => [m.id, m])), [mediaQ.data]);
  const jobByMedia = useMemo(() => new Map((mediaQ.data?.jobs ?? []).map((j) => [j.mediaId, j])), [mediaQ.data]);

  const clearTimer = (id: string): void => {
    const t = timers.current.get(id);
    if (t) {
      clearInterval(t);
      timers.current.delete(id);
    }
  };

  const addFiles = useCallback((files: File[]): void => {
    const nextInvalid: InvalidPick[] = [];
    const accepted: QueueRow[] = [];
    for (const f of files) {
      const v = validateUploadFile(f.name, f.size);
      if (!v.ok) {
        nextInvalid.push({ name: f.name, reasonKey: 'media.upload.invalidType' });
        continue;
      }
      seq.current += 1;
      accepted.push({ id: `q-${seq.current}`, file: f, phase: 'UPLOADING', uploadPercent: 0, mediaId: null, localError: null, started: false, metadataOnly: false });
    }
    setInvalid(nextInvalid);
    if (accepted.length > 0) setRows((prev) => [...prev, ...accepted]);
  }, []);

  const uploadOne = useCallback(async (row: QueueRow, unitId: string, folder: string, tags: string[]): Promise<void> => {
    if (inFlight.current.has(row.id)) return;
    inFlight.current.add(row.id);
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, started: true } : r));
    const timer = MOCK_ENABLED ? setInterval(() => {
      setRows((prev) => prev.map((r) => (r.id === row.id && r.phase === 'UPLOADING' ? { ...r, uploadPercent: Math.min(92, r.uploadPercent + 9 + Math.round(Math.random() * 9)) } : r)));
    }, 90) : null;
    if (timer) timers.current.set(row.id, timer);
    try {
      const created = row.metadataOnly && row.mediaId ? [await updateMediaTag(row.mediaId, tags.join(', ')).then(m => m.id)] : await uploadMedia([row.file], { unitId, folder, tags });
      clearTimer(row.id);
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, mediaId: created[0] ?? null, uploadPercent: 100, localError: null, metadataOnly: false } : r)));
      void qc.invalidateQueries({ queryKey: ['media'] });
      if (tags.length) invalidateBackendPlans(qc);
    } catch (err) {
      clearTimer(row.id);
      const message = err instanceof ApiError ? err.message : 'Không gửi được tệp lên máy chủ.';
      const uploaded = err instanceof ApiError && err.code === 'MEDIA_TAG_SAVE_FAILED' ? (err.details as { mediaId?: string } | undefined)?.mediaId : undefined;
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, phase: 'UPLOAD_FAILED', uploadPercent: 0, localError: message, ...(uploaded ? { mediaId: uploaded, metadataOnly: true } : {}) } : r)));
    } finally {
      inFlight.current.delete(row.id);
    }
  }, [qc]);

  /** Bắt đầu tải tất cả tệp đang chờ — song song, kết quả từng tệp độc lập. */
  const startAll = useCallback(
    (unitId: string, folder: string, tags: string[]): void => {
      const pending = rows.filter((r) => !r.started && r.mediaId === null && r.phase !== 'UPLOAD_FAILED');
      for (const r of pending) void uploadOne(r, unitId, folder, tags);
    },
    [rows, uploadOne],
  );

  const retry = useCallback(
    (rowId: string, unitId: string, folder: string, tags: string[]): void => {
      const row = rows.find((r) => r.id === rowId);
      if (!row) return;
      const retryRow: QueueRow = { ...row, phase: 'UPLOADING', uploadPercent: 0, mediaId: row.metadataOnly ? row.mediaId : null, localError: null, started: false };
      setRows((prev) => prev.map((r) => r.id === rowId ? retryRow : r));
      void uploadOne(retryRow, unitId, folder, tags);
    },
    [rows, uploadOne],
  );

  const remove = useCallback((rowId: string): void => {
    clearTimer(rowId);
    setRows((prev) => {
      const target = prev.find((r) => r.id === rowId);
      // Gỡ tệp lỗi đã có bản ghi trên server → xóa bản ghi lỗi luôn cho sạch kho.
      if (target?.mediaId) {
        const m = mediaById.get(target.mediaId);
        if (m && m.status === 'FAILED') void deleteMedia(target.mediaId).catch(() => undefined);
      }
      return prev.filter((r) => r.id !== rowId);
    });
  }, [mediaById]);

  const resolved: UploadRow[] = useMemo(
    () =>
      rows.map((r) => {
        if (r.phase === 'UPLOAD_FAILED') {
          return { id: r.id, file: r.file, stage: 'FAILED' as UploadStage, percent: 0, reason: 'NETWORK', errorMessage: r.localError };
        }
        if (r.mediaId) {
          const m = mediaById.get(r.mediaId);
          if (m) {
            const derived = stageOfServerMedia(m, jobByMedia.get(r.mediaId));
            return { id: r.id, file: r.file, ...derived };
          }
          return { id: r.id, file: r.file, stage: 'PENDING' as UploadStage, percent: 0, reason: null, errorMessage: null };
        }
        return { id: r.id, file: r.file, stage: 'UPLOADING' as UploadStage, percent: r.uploadPercent, reason: null, errorMessage: null, waitingToUpload: !r.started };
      }),
    [rows, mediaById, jobByMedia],
  );

  const busy = resolved.some((r) => rows.find(row => row.id === r.id)?.started && (r.stage === 'UPLOADING' || r.stage === 'PENDING' || r.stage === 'PROCESSING'));
  const counts = useMemo(() => {
    return {
      ready: resolved.filter((r) => r.stage === 'READY').length,
      failed: resolved.filter((r) => r.stage === 'FAILED').length,
      total: resolved.length,
    };
  }, [resolved]);

  const clearAll = useCallback((): void => {
    for (const id of timers.current.keys()) clearTimer(id);
    setRows([]);
    setInvalid([]);
  }, []);

  return { rows: resolved, invalid, addFiles, startAll, retry, remove, clearAll, busy, counts };
}
