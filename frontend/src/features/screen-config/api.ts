import { api } from '@/shared/lib/api';
import { screenGroupSchema, screenGroupsSchema, type ScreenGroupInput } from './types';
export async function fetchScreenGroups(signal?: AbortSignal) { return screenGroupsSchema.parse(await api.get<unknown>('/screen-groups', { signal })).groups; }
export async function saveScreenGroup(id: string, input: ScreenGroupInput) {
  const raw = await api.put<{ group: unknown }>(`/screen-groups/${encodeURIComponent(id)}`, input); return screenGroupSchema.parse(raw.group);
}

export async function createScreenGroup(input: ScreenGroupInput) { const raw=await api.post<{group:unknown}>('/screen-groups',input); return screenGroupSchema.parse(raw.group); }
