import { api } from '@/shared/lib/api';
import { playsSchema } from './types';
export async function fetchPlays(signal?:AbortSignal){return playsSchema.parse(await api.get<unknown>('/reports/plays',{signal})).plays;}
