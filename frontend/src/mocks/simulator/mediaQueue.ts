/**
 * Hàng đợi chuyển mã FFmpeg mô phỏng (BE-08, mục 5.2 — tối đa FFMPEG_WORKERS tác vụ đồng thời).
 * Tệp thứ 3 trở đi nằm ở trạng thái "Chờ xử lý" (PENDING) cho tới khi có worker trống.
 * Tiến trình cập nhật trên MediaFile.status + MediaJob.progress; client poll API để đọc.
 */
import {
  FFMPEG_WORKERS,
  MEDIA_JOB_IMAGE_MAX_MS,
  MEDIA_JOB_IMAGE_MIN_MS,
  MEDIA_JOB_VIDEO_MAX_MS,
  MEDIA_JOB_VIDEO_MIN_MS,
} from '@/shared/config/realtime';
import { getDb, nextId } from '../db';
import type { MediaJob } from '../db/types';
import type { MediaFile } from '@/shared/types/domain';

let tickTimer: ReturnType<typeof setInterval> | null = null;

function pickDuration(kind: 'VIDEO' | 'IMAGE'): number {
  if (kind === 'VIDEO') {
    return MEDIA_JOB_VIDEO_MIN_MS + Math.random() * (MEDIA_JOB_VIDEO_MAX_MS - MEDIA_JOB_VIDEO_MIN_MS);
  }
  return MEDIA_JOB_IMAGE_MIN_MS + Math.random() * (MEDIA_JOB_IMAGE_MAX_MS - MEDIA_JOB_IMAGE_MIN_MS);
}

function fakeSha(seed: string): string {
  let h = 0x811c9dc5;
  const out: string[] = [];
  for (let r = 0; r < 4; r += 1) {
    h = 0x811c9dc5;
    for (const ch of `${seed}#${r}#${Date.now()}`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out.push(h.toString(16).padStart(8, '0'));
  }
  return out.join('');
}

function finishJob(media: MediaFile, job: MediaJob): void {
  const db = getDb();
  if (job.willFail) {
    media.status = 'FAILED';
    media.failureReason = job.failReason ?? 'TRANSCODE_FAILED';
    media.durationSec = 0;
    db.mediaJobs.delete(media.id);
    return;
  }
  media.status = 'READY';
  media.readyAt = new Date().toISOString();
  media.failureReason = null;
  // Bản xuất theo cấu hình màn hình mặc định: Ngang Full HD 1920×1080 (BE-08).
  media.outputs = [
    {
      id: nextId('out'),
      profileName: 'Ngang Full HD (mặc định)',
      width: 1920,
      height: 1080,
      sizeBytes: Math.round(media.sizeBytes * (media.type === 'VIDEO' ? 0.86 : 0.7)),
      checksumSha256: fakeSha(media.id),
      status: 'READY',
      path: `/media/derived/${media.id}_1920x1080.${media.type === 'VIDEO' ? 'mp4' : 'jpg'}`,
    },
  ];
  db.mediaJobs.delete(media.id);
}

function scheduleWaiting(): void {
  const db = getDb();
  const active = [...db.mediaJobs.values()].filter((j) => j.state === 'PROCESSING').length;
  let free = FFMPEG_WORKERS - active - db.outputJobs.filter((j) => j.state === 'PROCESSING').length;
  if (free <= 0) return;
  for (const [mediaId, job] of db.mediaJobs) {
    if (free <= 0) break;
    if (job.state !== 'PENDING') continue;
    job.state = 'PROCESSING';
    job.startedAt = Date.now();
    job.progress = 1;
    const media = db.media.find((m) => m.id === mediaId);
    if (media) media.status = 'PROCESSING';
    free -= 1;
  }
  for (const job of db.outputJobs) {
    if (free <= 0) break;
    if (job.state !== 'PENDING') continue;
    const output = db.media.find((m) => m.id === job.mediaId)?.outputs.find((o) => o.id === job.outputId);
    if (!output) continue;
    job.state = 'PROCESSING'; job.startedAt = Date.now(); output.status = 'PROCESSING'; free -= 1;
  }
}

function tick(): void {
  const db = getDb();
  const now = Date.now();
  db.outputJobs = db.outputJobs.filter((job) => db.media.some((media) => media.id === job.mediaId && media.outputs.some((output) => output.id === job.outputId)));
  for (const [mediaId, job] of [...db.mediaJobs]) {
    if (job.state !== 'PROCESSING') continue;
    const media = db.media.find((m) => m.id === mediaId);
    if (!media) {
      db.mediaJobs.delete(mediaId);
      continue;
    }
    const elapsed = now - (job.startedAt ?? now);
    const pct = Math.min(99, Math.round((elapsed / job.durationMs) * 100));
    job.progress = pct;
    if (elapsed >= job.durationMs) {
      job.progress = 100;
      finishJob(media, job);
    }
  }
  for (const job of [...db.outputJobs]) {
    if (job.state !== 'PROCESSING' || now - (job.startedAt ?? now) < job.durationMs) continue;
    const output = db.media.find((m) => m.id === job.mediaId)?.outputs.find((o) => o.id === job.outputId);
    if (output) { output.status = 'READY'; output.checksumSha256 = fakeSha(output.id); }
    db.outputJobs = db.outputJobs.filter((item) => item !== job);
  }
  scheduleWaiting();
}

export function startMediaWorker(): void {
  if (tickTimer) return;
  tickTimer = setInterval(tick, 350);
}

/** Dừng worker (dùng trong test để dọn timer sau mỗi ca). */
export function stopMediaWorker(): void {
  if (!tickTimer) return;
  clearInterval(tickTimer);
  tickTimer = null;
}

/** Đưa một tệp vừa tải lên vào hàng đợi xử lý. */
export function enqueueMediaJob(media: MediaFile, opts: { willFail: boolean; failReason: MediaJob['failReason'] }): void {
  const db = getDb();
  db.mediaJobs.set(media.id, {
    mediaId: media.id,
    state: 'PENDING',
    progress: 0,
    startedAt: null,
    durationMs: pickDuration(media.type),
    willFail: opts.willFail,
    failReason: opts.failReason,
  });
  scheduleWaiting();
}

/** Danh sách tác vụ đang có trong hàng đợi (cho handler GET /media/jobs). */
export function listMediaJobs(): MediaJob[] {
  return [...getDb().mediaJobs.values()];
}
