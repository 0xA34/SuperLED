import { api } from '@/shared/lib/api';
import {
  deviceEventsResponseSchema,
  deviceResponseSchema,
  devicesResponseSchema,
  type DeviceDto,
  type DeviceEventDto,
} from './types';

/** FE-02 · BE-06 — danh sách thiết bị trong phạm vi (server đã lọc theo quyền, Operator chỉ thấy thiết bị được giao). */
export async function fetchDevices(signal?: AbortSignal): Promise<DeviceDto[]> {
  return devicesResponseSchema.parse(await api.get<unknown>('/devices', { signal })).devices;
}

export async function fetchDevice(deviceId: string, signal?: AbortSignal): Promise<DeviceDto> {
  return deviceResponseSchema.parse(await api.get<unknown>(`/devices/${encodeURIComponent(deviceId)}`, { signal })).device;
}

export async function fetchDeviceEvents(deviceId: string): Promise<DeviceEventDto[]> {
  return deviceEventsResponseSchema.parse(await api.get<unknown>(`/devices/${encodeURIComponent(deviceId)}/events`)).events;
}

/** BE-06 · SRS 3.1 — thu hồi thiết bị (có hiệu lực máy chủ ngay; Box offline chờ xác nhận). */
export async function revokeDevice(deviceId: string): Promise<DeviceDto> {
  return deviceResponseSchema.parse(await api.post<unknown>(`/devices/${encodeURIComponent(deviceId)}/revoke`)).device;
}

/** [MOCK ONLY] Bật/tắt "mạng" Box để diễn NT-04 — không tồn tại ở backend thật. */
export async function simSetDeviceNetwork(deviceId: string, up: boolean): Promise<void> {
  await api.post(`/devices/${encodeURIComponent(deviceId)}/sim/network`, { up });
}
