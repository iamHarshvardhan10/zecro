import { z } from 'zod'

export const updateMemberSchema = z
  .object({
    roleId: z.uuid({ error: 'Invalid role' }).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.roleId !== undefined || v.isActive !== undefined, { error: 'Nothing to update' })
