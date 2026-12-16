import { useQuery } from '@tanstack/react-query';
import { fetchPlays } from './api';
export function usePlays(){return useQuery({queryKey:['reports','plays'],queryFn:({signal})=>fetchPlays(signal),refetchInterval:30000});}
