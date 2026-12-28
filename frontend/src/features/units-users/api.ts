import { api } from '@/shared/lib/api';
import { usersSchema, userAccountSchema, type UserAccountDto } from './types';
export async function fetchUsers(signal?: AbortSignal) { return usersSchema.parse(await api.get<unknown>('/users', { signal })).users; }
export async function updateUser(id: string, changes: Partial<Omit<UserAccountDto,'id'|'createdAt'>> & { password?: string }) { const result = await api.patch<{user:unknown}>(`/users/${encodeURIComponent(id)}`, changes); return userAccountSchema.parse(result.user); }
export async function createUnit(input: {name:string;code:string;parentId:string;timezone:string}) { return api.post('/units', input); }
export async function updateUnit(id: string, changes: {name?:string;parentId?:string;timezone?:string}) { return api.patch(`/units/${encodeURIComponent(id)}`, changes); }
export async function deleteUnit(id: string) { return api.delete(`/units/${encodeURIComponent(id)}`); }

export async function createUser(input: Omit<UserAccountDto, 'id' | 'createdAt'> & { password: string }) { const result = await api.post<{user:unknown}>('/users', input); return userAccountSchema.parse(result.user); }
