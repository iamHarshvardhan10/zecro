import { z } from 'zod'
import { emailField, nameField, passwordField } from './common.validation.js'

export const createInvitationSchema = z.object({
  email: emailField,
  roleId: z.uuid({ error: 'Select a role' }),
})

export const acceptInvitationSchema = z.object({
  name: nameField,
  password: passwordField,
})

export const tokenParam = z.object({
  token: z.string().min(20).max(100),
})
