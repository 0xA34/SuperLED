import { useQuery } from '@tanstack/react-query';
import { fetchPlays } from './api';
import type { PlayFilters } from './types';
export function usePlays(filters:PlayFilters,enabled:boolean){return useQuery({queryKey:['reports','plays',filters],queryFn:({signal})=>fetchPlays(filters,signal),refetchInterval:30000,enabled});}
