import { z } from 'zod'
import { organizationDetailsSchema } from './auth.validation.js'

export const updateOrganizationSchema = organizationDetailsSchema.partial()

export const changePlanSchema = z.object({
  planCode: z.string({ error: 'Plan is required' }).trim().toLowerCase().min(1),
})
