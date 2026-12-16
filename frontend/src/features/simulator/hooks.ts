import { useMutation, useQuery } from '@tanstack/react-query';
import { fetchPairingDemo, fetchSimulator, setSimulatorPattern } from './api';
export function useSimulator(deviceId:string|null){return useQuery({queryKey:['simulator',deviceId],queryFn:({signal})=>fetchSimulator(deviceId!,signal),enabled:!!deviceId,refetchInterval:5000});}

export function usePairingDemo(enabled:boolean){return useQuery({queryKey:['simulator','pairing-demo'],queryFn:({signal})=>fetchPairingDemo(signal),enabled:enabled&&import.meta.env.DEV});}

export function useSimulatorPattern(){return useMutation({mutationFn:({deviceId,active,powerLoss}:{deviceId:string;active:boolean;powerLoss?:boolean})=>setSimulatorPattern(deviceId,active,powerLoss)});}
