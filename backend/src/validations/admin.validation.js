import { z } from 'zod'
import { VIEW_KEYS } from '../services/admin.service.js'
import { emailField } from './common.validation.js'

export const adminLoginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
  code: z
    .string({ error: 'Enter the code from your authenticator app' })
    .transform((v) => v.replace(/\s/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, 'The code has 6 digits')),
})

export const organizationsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  plan: z.string().trim().max(50).optional(),
  view: z.enum(VIEW_KEYS).default('all'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
})
