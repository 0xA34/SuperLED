import { z } from 'zod';
export const userAccountSchema = z.object({ id: z.string(), username: z.string(), email: z.string().email().optional(), fullName: z.string(), role: z.enum(['SUPER_ADMIN','UNIT_ADMIN','OPERATOR']), unitId: z.string(), isActive: z.boolean(), scopeGrants: z.array(z.object({ unitId: z.string(), includeDescendants: z.boolean() })), assignedDeviceIds: z.array(z.string()), fullUnitAccess: z.boolean(), createdAt: z.string() });
export const usersSchema = z.object({ users: z.array(userAccountSchema) });
export type UserAccountDto = z.infer<typeof userAccountSchema>;
