import { z } from 'zod'
import { RESERVED_KEYS } from '../services/payroll.service.js'
import { WEEKLY_OFF } from '../services/payrollCalc.js'
import { emailField, optionalText } from './common.validation.js'

const year = z.coerce.number({ error: 'Invalid year' }).int().min(2000).max(2100)
const month = z.coerce.number({ error: 'Invalid month' }).int().min(1).max(12)

export const monthQuery = z.object({ year, month })

const componentSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Component keys use lowercase letters, numbers and _ (e.g. hra)')
    .refine((k) => !RESERVED_KEYS.has(k), 'This key is already used by the salary slip; pick another'),
  label: z.string().trim().min(1, 'Give the component a name').max(60, 'Keep the name short'),
  type: z.enum(['earning', 'deduction']),
})

export const settingsSchema = z
  .object({
    components: z
      .array(componentSchema)
      .min(1, 'Add at least one salary component')
      .max(40, 'At most 40 components')
      .refine((list) => new Set(list.map((c) => c.key)).size === list.length, 'Two components have the same key'),
    paidLeaveTypes: z.array(z.enum(['vacation', 'sick', 'personal', 'parental'])).transform((l) => [...new Set(l)]),
    countAbsences: z.boolean(),
    halfDayHours: z.coerce.number({ error: 'Enter hours' }).min(0, 'Hours cannot be negative').max(24, 'At most 24 hours'),
    weeklyOff: z.enum(WEEKLY_OFF),
    sandwichRule: z.boolean(),
    templateId: z.uuid({ error: 'Invalid template' }).nullable(),
  })
  .partial()

const amount = z.coerce
  .number({ error: 'Enter an amount' })
  .min(0, 'Amounts cannot be negative')
  .max(1e9, 'That amount is too large')
  .transform((n) => Math.round(n * 100) / 100)

export const salarySchema = z.object({
  amounts: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), amount).default({}),
  employeeCode: optionalText(40),
  pan: optionalText(20),
  bankName: optionalText(80),
  bankAccount: optionalText(40),
  // The member's own rules; null (or left out) = the organization's rule.
  rules: z
    .object({
      weeklyOff: z.enum(WEEKLY_OFF).nullable(),
      countAbsences: z.boolean().nullable(),
      halfDayHours: z.coerce.number({ error: 'Enter hours' }).min(0, 'Hours cannot be negative').max(24, 'At most 24 hours').nullable(),
      sandwichRule: z.boolean().nullable(),
    })
    .partial()
    .default({}),
})

export const generateSchema = z.object({ userId: z.uuid({ error: 'Invalid member' }), year, month })

export const sendSchema = z.object({
  message: z.string().trim().max(5000, 'Keep the message under 5000 characters').optional(),
  cc: z.array(emailField).max(10, 'At most 10 addresses').default([]),
})

export const userIdParam = z.object({ userId: z.uuid({ error: 'Invalid member' }) })
