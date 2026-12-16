import { api } from '@/shared/lib/api';
import { playsSchema, type PlayFilters } from './types';
export async function fetchPlays(filters:PlayFilters,signal?:AbortSignal){
 const params=new URLSearchParams();for(const [key,value] of Object.entries(filters)){if(Array.isArray(value))value.forEach((v)=>params.append(key,v));else if(value!=='')params.set(key,String(value));}
 return playsSchema.parse(await api.get<unknown>(`/reports/plays?${params}`,{signal}));
}
