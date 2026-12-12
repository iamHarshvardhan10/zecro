import { z } from 'zod'
import { emailField, passwordField, nameField, optionalText } from './common.validation.js'

export const organizationDetailsSchema = z.object({
  name: z.string({ error: 'Organization name is required' }).trim().min(2, 'Organization name must be at least 2 characters').max(100),
  industry: optionalText(100),
  size: optionalText(20),
  country: optionalText(100),
  phone: optionalText(30),
  website: optionalText(200),
  address: optionalText(300),
})

export const registerSchema = z.object({
  organization: organizationDetailsSchema,
  user: z.object({
    name: nameField,
    email: emailField,
    password: passwordField,
  }),
  planCode: z.string().trim().toLowerCase().default('free'),
})

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
})
