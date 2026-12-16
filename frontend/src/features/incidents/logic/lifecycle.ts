/** VH-01 / NT-07: hàm thuần tính chuyển trạng thái một sự cố cho một Box và một nguyên nhân. */
export type IncidentCause = 'DISCONNECTED' | 'MISSING_CONTENT';
export interface IncidentEpisode {
  deviceId: string;
  cause: IncidentCause;
  startedAt: number;
  resolvedAt: number | null;
  notifiedAt: number | null;
  recoveryNotifiedAt: number | null;
}
export type IncidentNotification = 'INCIDENT' | 'RECOVERY';
export interface IncidentTransition { episode: IncidentEpisode | null; notifications: IncidentNotification[] }
export function transitionIncident(previous: IncidentEpisode | null, input: { deviceId: string; cause: IncidentCause; active: boolean; now: number; thresholdMs: number }): IncidentTransition {
  const { deviceId, cause, active, now, thresholdMs } = input;
  if (previous && (previous.deviceId !== deviceId || previous.cause !== cause)) throw new Error('Sự cố không cùng thiết bị và nguyên nhân.');
  if (!Number.isFinite(now) || !Number.isFinite(thresholdMs) || thresholdMs < 0) throw new RangeError('Thời gian không hợp lệ.');
  if (active) {
    const episode = !previous || previous.resolvedAt !== null ? { deviceId, cause, startedAt: now, resolvedAt: null, notifiedAt: null, recoveryNotifiedAt: null } : { ...previous };
    if (episode.notifiedAt === null && now - episode.startedAt >= thresholdMs) {
      episode.notifiedAt = now;
      return { episode, notifications: ['INCIDENT'] };
    }
    return { episode, notifications: [] };
  }
  if (!previous || previous.resolvedAt !== null) return { episode: previous, notifications: [] };
  const episode = { ...previous, resolvedAt: now };
  if (episode.notifiedAt !== null) { episode.recoveryNotifiedAt = now; return { episode, notifications: ['RECOVERY'] }; }
  return { episode, notifications: [] };
}
