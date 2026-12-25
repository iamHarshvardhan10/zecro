import { z } from 'zod'
import { optionalText } from './common.validation.js'

const isoDate = z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' })
const year = z.coerce.number({ error: 'Invalid year' }).int().min(2000).max(2100)

export const yearQuery = z.object({ year: year.optional() })

export const requestsQuery = z.object({
  year: year.optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
})

export const applySchema = z
  .object({
    type: z.enum(['vacation', 'sick', 'personal', 'parental'], { error: 'Choose the type of leave' }),
    duration: z.enum(['full_day', 'half_day']).default('full_day'),
    halfDayPeriod: z.enum(['first_half', 'second_half']).nullish(),
    from: isoDate,
    // Last day for full-day leave; ignored for a half day.
    to: isoDate.nullish(),
    reason: z
      .string({ error: 'Write a reason for the leave' })
      .trim()
      .min(3, 'Write a reason for the leave')
      .max(2000, 'Keep the reason under 2000 characters'),
  })
  .refine((v) => v.duration !== 'half_day' || v.halfDayPeriod, {
    error: 'Choose the first or second half of the day',
    path: ['halfDayPeriod'],
  })
  .refine((v) => v.duration === 'half_day' || !v.to || v.from <= v.to, {
    error: 'The last day must be on or after the first day',
    path: ['to'],
  })
  .refine((v) => v.duration === 'half_day' || (v.to ?? v.from).slice(0, 4) === v.from.slice(0, 4), {
    error: 'A request must stay within one calendar year; split it into two requests',
    path: ['to'],
  })

export const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected'], { error: 'Choose approve or reject' }),
  note: optionalText(1000),
})

export const allowanceSchema = z.object({
  year,
  totalDays: z.coerce
    .number({ error: 'Enter the number of days' })
    .min(0, 'Days cannot be negative')
    .max(365, 'At most 365 days')
    .refine((n) => Number.isInteger(n * 2), 'Use whole or half days, e.g. 10 or 10.5'),
})

export const holidaySchema = z.object({
  date: isoDate,
  name: z.string({ error: 'Name the holiday' }).trim().min(2, 'Name the holiday').max(80, 'Keep the name under 80 characters'),
})

export const holidaysSchema = z.object({
  holidays: z
    .array(holidaySchema)
    .min(1, 'Add at least one holiday')
    .max(50, 'Add at most 50 holidays at a time')
    .refine((list) => new Set(list.map((h) => h.date)).size === list.length, 'Two of these holidays are on the same date'),
})

export const userIdParam = z.object({ userId: z.uuid({ error: 'Invalid member' }) })
