import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { downloadPolicySchema,type DownloadPolicy } from './types';
export async function fetchPolicy(unitId:string,signal?:AbortSignal){return z.object({policy:downloadPolicySchema}).parse(await api.get<unknown>(`/download-policy/${encodeURIComponent(unitId)}`,{signal})).policy;}
export async function savePolicy(policy:DownloadPolicy){return z.object({policy:downloadPolicySchema}).parse(await api.put<unknown>(`/download-policy/${encodeURIComponent(policy.unitId)}`,policy)).policy;}
