import { api } from '@/shared/lib/api';
import { pairingDemoSchema, simulatorResponseSchema } from './types';
export async function fetchSimulator(deviceId:string,signal?:AbortSignal) {return simulatorResponseSchema.parse(await api.get<unknown>(`/simulator/${encodeURIComponent(deviceId)}`,{signal})).context;}

export async function fetchPairingDemo(signal?:AbortSignal) {return pairingDemoSchema.parse(await api.get<unknown>('/simulator/pairing-demo',{signal})).sessions;}

export async function setSimulatorPattern(deviceId:string,active:boolean,powerLoss=false){return api.post(`/simulator/${encodeURIComponent(deviceId)}/pattern`,{active,powerLoss});}
