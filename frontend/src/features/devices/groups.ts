import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useSessionStore } from '@/shared/auth/session-store';
import { backendApiRequest } from '@/shared/lib/api';
import { invalidateBackendPlans } from '@/shared/lib/plan-queries';

const groupSchema = z.object({
  id: z.string(), unit: z.string(), name: z.string(),
  boxes: z.array(z.string()), rev: z.number().int().positive(),
});

export type ScreenGroup = z.infer<typeof groupSchema>;
type Change =
  | { action: 'save'; group: ScreenGroup }
  | { action: 'delete'; group: ScreenGroup };

function groupPath(unit: string, id?: string) {
  const suffix = id ? `/${encodeURIComponent(id)}` : '';
  return `/screen-groups${suffix}?unit=${encodeURIComponent(unit)}`;
}

export function useScreenGroups(unit: string, enabled = true) {
  const userId = useSessionStore(s => s.user?.id);
  return useQuery({
    queryKey: ['screen-groups', unit, userId],
    enabled: enabled && Boolean(unit && userId),
    queryFn: async ({ signal }) => groupSchema.array().parse(await backendApiRequest(groupPath(unit), { signal })),
    staleTime: 0,
  });
}

export function useGroupMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, group }: Change) => {
      const path = groupPath(group.unit, group.id);
      if (action === 'delete') {
        await backendApiRequest(`${path}&rev=${group.rev}`, { method: 'DELETE' });
        return;
      }
      const { name, boxes, rev } = group;
      return groupSchema.parse(await backendApiRequest(path, {
        method: group.id ? 'PUT' : 'POST', body: { name: name.trim(), boxes, rev },
      }));
    },
    onSettled: (_data, _err, { group }) => {
      void client.invalidateQueries({ queryKey: ['screen-groups', group.unit] });
      invalidateBackendPlans(client);
    },
  });
}
