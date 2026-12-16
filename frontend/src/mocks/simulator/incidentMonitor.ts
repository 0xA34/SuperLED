import { getDb, nextId } from '../db';
import { transitionIncident, type IncidentCause, type IncidentNotification } from '@/features/incidents/logic/lifecycle';
import { resolveContent } from '@/shared/schedule-engine';
import { snapshotToEngine } from '@/shared/lib/schedule-adapt';
import type { Device, Incident } from '@/shared/types/domain';

/** VH-01: lịch đã giao cần phát nhưng Box trực tuyến chưa nhận phiên bản. */
function missingRequiredContent(device: Device, now: number): boolean {
  if (!device.isOnline || (device.releaseDeliveredVersion ?? 0) <= (device.releaseReceivedVersion ?? 0)) return false;
  const release = getDb().releases.find((r) => r.deliveries.some((d) => d.deviceId === device.id && d.version === device.releaseDeliveredVersion));
  if (!release) return false;
  const engine = snapshotToEngine(release.snapshot);
  const db = getDb(); const state = db.sim.get(device.id);
  const announcements = db.announcements.filter((a) => a.unitId === device.unitId && a.deliveries.some((d) => d.deviceId === device.id && d.state === 'PLAYING')).map((a) => ({id:a.id,unitId:a.unitId,title:a.title,deviceIds:[device.id],startAt:a.createdAt,endAt:a.endAt,active:true}));
  const testPatterns = (state?.testPatternUntil ?? 0) > now ? [{id:'pattern',unitId:device.unitId,active:true}] : [];
  const result = resolveContent({ ...engine, unitId: device.unitId, device: { id: device.id, unitId: device.unitId, name: device.name }, announcements, testPatterns }, now);
  return result.reason.source === 'SCHEDULE' && result.mediaIds.length > 0;
}
function sendNotification(incident: Incident, kind: IncidentNotification, at: string): void {
  const db = getDb(); const config = db.incidentConfigs.find((c) => c.unitId === incident.unitId); if (!config?.recipients.length) return;
  db.incidentOutbox.unshift({ id: nextId('mail'), unitId: incident.unitId, deviceId: incident.deviceId, incidentId: incident.id, kind, recipients: [...config.recipients], subject: `${kind === 'INCIDENT' ? 'Sự cố' : 'Phục hồi'} · ${incident.deviceName}`, body: `${incident.detail} Mất Internet chỉ xác nhận mất liên lạc; trạng thái tấm LED cần kiểm tra tại chỗ.`, at });
}
/** Chạy cùng nhịp mô phỏng; không phụ thuộc ngưỡng email để quyết định Offline. */
export function scanIncidents(now: number = Date.now()): void {
 const db = getDb();
 for (const device of db.devices.filter((d) => !d.isRevoked)) {
  const config = db.incidentConfigs.find((c) => c.unitId === device.unitId); if (!config) continue;
  for (const cause of ['DISCONNECTED','MISSING_CONTENT'] as const satisfies readonly IncidentCause[]) {
   const active = cause === 'DISCONNECTED' ? !device.isOnline : missingRequiredContent(device, now);
   const key = `${device.id}:${cause}`; const existing = db.incidents.find((i) => i.deviceId === device.id && i.type === cause && i.status === 'OPEN');
   const previous = db.incidentEpisodes.get(key) ?? (existing ? { deviceId: device.id, cause, startedAt: Date.parse(existing.startedAt), resolvedAt: null, notifiedAt: null, recoveryNotifiedAt: null } : null);
   const result = transitionIncident(previous, { deviceId: device.id, cause, active, now, thresholdMs: (cause === 'DISCONNECTED' ? config.disconnectedMinutes : config.missingMinutes) * 60_000 });
   if (!result.episode) continue;
   if (result.notifications.includes('INCIDENT') && !config.recipients.length) result.episode.notifiedAt = null;
   db.incidentEpisodes.set(key, result.episode);
   let incident = existing;
   if (active && !incident) {
    incident = { id: nextId('inc'), type: cause, unitId: device.unitId, deviceId: device.id, deviceName: device.name, branchName: db.units.find((u) => u.id === device.unitId)?.name ?? device.unitId, startedAt: new Date(now).toISOString(), lastReportAt: device.lastSeen, status: 'OPEN', detail: cause === 'DISCONNECTED' ? 'Thiết bị mất liên lạc; cần kiểm tra LED tại chỗ.' : 'Thiết bị trực tuyến chưa nhận đủ phiên bản cần phát.' };
    db.incidents.unshift(incident);
   }
   if (incident) {
    incident.lastReportAt = device.lastSeen;
    if (!active) incident.status = 'RESOLVED';
    for (const kind of result.notifications) sendNotification(incident, kind, new Date(now).toISOString());
   }
  }
 }
}
