import { z } from 'zod';
import { validateDisplayRegion } from './logic/fit';
const positive = z.number().int().min(1).max(16384);
export const screenGroupInputSchema = z.object({ unitId: z.string().min(1), name: z.string().trim().min(1).max(120), frameWidth: positive, frameHeight: positive, x: z.number().int().min(0), y: z.number().int().min(0), width: positive, height: positive, orientation: z.enum(['LANDSCAPE', 'PORTRAIT']), fit: z.enum(['CONTAIN', 'COVER', 'STRETCH']), bitrateKbps: z.number().int().min(1).max(100000), testDurationSec: z.number().int().min(5).max(3600), deviceIds: z.array(z.string()) }).superRefine((v, ctx) => {
  if (!validateDisplayRegion({ width: v.frameWidth, height: v.frameHeight }, { x: v.x, y: v.y, width: v.width, height: v.height })) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['width'], message: 'Vùng ảnh phải nằm trong khung mã hóa.' });
  if (new Set(v.deviceIds).size !== v.deviceIds.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['deviceIds'], message: 'Thiết bị bị trùng.' });
});
export const screenGroupSchema = z.object({ id: z.string(), unitId: z.string(), name: z.string(), frameWidth: positive, frameHeight: positive, x: z.number(), y: z.number(), width: positive, height: positive, orientation: z.enum(['LANDSCAPE', 'PORTRAIT']), fit: z.enum(['CONTAIN', 'COVER', 'STRETCH']), bitrateKbps: z.number(), testDurationSec: z.number(), deviceIds: z.array(z.string()), updatedAt: z.string() });
export const screenGroupsSchema = z.object({ groups: z.array(screenGroupSchema) });
export type ScreenGroup = z.infer<typeof screenGroupSchema>;
export type ScreenGroupInput = z.infer<typeof screenGroupInputSchema>;
