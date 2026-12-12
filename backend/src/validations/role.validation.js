import { z } from 'zod'
import { isValidPermission } from '../config/permissions.js'
import { optionalText } from './common.validation.js'

const permissionsField = z
  .array(z.string().refine(isValidPermission, { error: (iss) => `Unknown permission: ${iss.input}` }))
  .transform((list) => [...new Set(list)])

export const createRoleSchema = z.object({
  name: z.string({ error: 'Role name is required' }).trim().min(2, 'Role name must be at least 2 characters').max(50),
  description: optionalText(200),
  permissions: permissionsField.default([]),
})

export const updateRoleSchema = createRoleSchema.partial()
