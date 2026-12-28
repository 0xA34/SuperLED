import { z } from 'zod';

/** The constraints already enforced by Config.valid() in server/admin.go. */
export const backendConfigSchema = z.object({
  Zone: z.string().refine(zone => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; } }, 'Múi giờ không hợp lệ.'),
  Width: z.number().int().min(16).max(4096).multipleOf(2), Height: z.number().int().min(16).max(4096).multipleOf(2),
  X: z.number().int().min(0), Y: z.number().int().min(0), W: z.number().int().min(2), H: z.number().int().min(2),
  Bitrate: z.number().int().min(128).max(50000), BoxKbps: z.number().int().min(0), SiteKbps: z.number().int().min(0), EmailDelay: z.number().int().min(0),
  Fit: z.enum(['contain', 'cover', 'stretch']), From: z.string(), To: z.string(), Email: z.union([z.literal(''), z.string().email()]), Review: z.boolean(),
}).superRefine((c, ctx) => {
  if (c.X + c.W > c.Width || c.Y + c.H > c.Height) ctx.addIssue({ code: 'custom', path: ['W'], message: 'Vùng ảnh phải nằm trong khung mã hóa.' });
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if ((c.From || c.To) && (!hhmm.test(c.From) || !hhmm.test(c.To) || c.From === c.To)) ctx.addIssue({ code: 'custom', path: ['From'], message: 'Khung tải cần đủ hai giờ khác nhau; để trống cả hai để tải cả ngày.' });
});
export type BackendConfig = z.infer<typeof backendConfigSchema>;

export function configErrors(config: BackendConfig): string[] {
  const parsed = backendConfigSchema.safeParse(config);
  if (parsed.success) return [];
  return [...new Set(parsed.error.issues.map(i => {
    const field = String(i.path[0]);
    if (i.code === 'custom') return i.message;
    if (field === 'Width' || field === 'Height') return 'Kích thước khung cần là số chẵn, từ 16 đến 4096 px.';
    if (['X', 'Y', 'W', 'H'].includes(field)) return 'Tọa độ cần là số nguyên không âm, kích thước vùng ảnh ít nhất 2 px.';
    if (field === 'Bitrate') return 'Bitrate cần từ 128 đến 50000 Kbps.';
    if (field === 'Email') return 'Email nhận cảnh báo không hợp lệ.';
    return 'Băng thông và thời gian chờ phải là số nguyên không âm.';
  }))];
}
