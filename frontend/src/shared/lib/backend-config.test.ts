import { expect, it } from 'vitest';
import { backendConfigSchema, configErrors, type BackendConfig } from './backend-config';
const config: BackendConfig = { Zone: 'Asia/Ho_Chi_Minh', Width: 1920, Height: 1080, X: 0, Y: 0, W: 1920, H: 1080, Bitrate: 3500, BoxKbps: 0, SiteKbps: 0, EmailDelay: 300, Fit: 'contain', From: '', To: '', Email: '', Review: false };
it('accepts unlimited bandwidth, an overnight window and a valid display region', () => {
  expect(backendConfigSchema.safeParse({ ...config, From: '23:00', To: '05:00' }).success).toBe(true);
  expect(configErrors(config)).toEqual([]);
});
it.each([{ Width: 1921 }, { X: 1 }, { W: 1 }, { Bitrate: 127 }, { Bitrate: 50001 }, { Zone: 'invalid/zone' }, { From: '08:00' }, { From: '08:00', To: '08:00' }, { BoxKbps: -1 }, { EmailDelay: 0.5 }, { Email: 'wrong' }])('rejects configuration outside the existing server constraints: %o', invalid => {
  expect(configErrors({ ...config, ...invalid }).length).toBeGreaterThan(0);
});
