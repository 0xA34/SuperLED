import { z } from 'zod';
import { api } from '@/shared/lib/api';
import { incidentSchema } from '@/features/dashboard/api';
import { incidentConfigSchema, outboxEntrySchema, type IncidentConfig } from './types';
export async function fetchIncidents(signal?: AbortSignal) { return z.object({incidents:z.array(incidentSchema)}).parse(await api.get<unknown>('/incidents?status=all',{signal})).incidents; }
export async function fetchIncidentConfigs(signal?: AbortSignal) { return z.object({configs:z.array(incidentConfigSchema)}).parse(await api.get<unknown>('/incidents/config',{signal})).configs; }
export async function fetchOutbox(signal?: AbortSignal) { return z.object({messages:z.array(outboxEntrySchema)}).parse(await api.get<unknown>('/incidents/outbox',{signal})).messages; }
export async function saveIncidentConfig(config: IncidentConfig) { return api.put(`/incidents/config/${encodeURIComponent(config.unitId)}`,config); }
