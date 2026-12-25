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

export const forgotPasswordSchema = z.object({ email: emailField })

export const resetPasswordSchema = z.object({
  token: z.string({ error: 'This reset link isn’t valid' }).min(1, 'This reset link isn’t valid').max(1000, 'This reset link isn’t valid'),
  password: passwordField,
})

export const changePasswordSchema = z.object({
  currentPassword: z.string({ error: 'Enter your current password' }).min(1, 'Enter your current password').max(200),
  newPassword: passwordField,
})

export const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
})
