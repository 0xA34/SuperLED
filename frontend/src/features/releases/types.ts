import type { ReleaseDraftStatus, ReleaseDelivery } from '@/shared/types/domain';
import type { ReleaseDiff } from '@/shared/lib/release-diff';
import type { PublishCheckResult } from '@/shared/lib/publish-check';
export interface ReleaseUnit { unitId: string; unitName: string; timezone: string; approvalWorkflow: boolean; status: ReleaseDraftStatus; authorName: string; updatedAt: string; lastPublishedAt: string | null; blockerCount: number; warningCount: number; deviceCount: number }
export interface ReleaseDetail {
  unit: { id: string; name: string; timezone: string; approvalWorkflow: boolean };
  draftState: { status: ReleaseDraftStatus; authorId: string; authorName: string; submittedAt: string | null; approvedAt: string | null; approvedByName: string | null; rejectedAt: string | null; rejectedByName: string | null; rejectReason: string | null };
  draft: { playlistCount: number; scheduleCount: number; fileCount: number; targetDeviceCount: number; hashSuffix: string };
  active: { id: string; publishedAt: string; publishedByName: string; approvedByName: string | null; versionByDevice: ReleaseDelivery[]; fileCount: number; scheduleCount: number } | null;
  historyPage: number;
  historyTotal: number;
  history: { id: string; publishedAt: string; publishedByName: string; approvedByName: string | null; fileCount: number; deviceCount: number; hash: string }[];
  deliveryProgress: { deviceId: string; version: number; phase: 'RECEIVE' | 'ACTIVATE'; progress: number; waitingWindow: boolean; remainingBytes: number; riskLate: boolean }[];
  diff: ReleaseDiff;
  blockers: PublishCheckResult;
}
