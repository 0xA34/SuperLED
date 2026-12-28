import type { QueryClient } from '@tanstack/react-query';
import { MOCK_ENABLED } from '@/shared/config/mock';

/** Playlists, schedules and defaults share one Go draft and revision. */
export function invalidateBackendPlans(client: QueryClient) {
  if (MOCK_ENABLED) return;
  for (const root of ['playlists', 'schedules', 'releases', 'backend-plans', 'backend-preflight', 'audit']) {
    void client.invalidateQueries({ queryKey: [root] });
  }
}
