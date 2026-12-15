import { z } from 'zod'

export const dateParam = z.object({ date: z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' }) })

const isoDate = z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' })

export const exportQuery = z
  .object({
    from: isoDate,
    to: isoDate,
    // single: all days in one sheet; daily: one sheet per day
    layout: z.enum(['single', 'daily']).default('single'),
  })
  .refine((q) => q.from <= q.to, { error: 'The start date must be on or before the end date', path: ['from'] })
  .refine((q) => (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 <= 366, {
    error: 'Export at most one year at a time',
    path: ['to'],
  })

export const scribeSchema = z.object({
  // null puts the day back on the automatic A–Z rotation.
  userId: z.uuid({ error: 'Invalid member' }).nullable(),
})

export const pointSchema = z.object({
  content: z
    .string({ error: 'Write the discussion point' })
    .trim()
    .min(1, 'Write the discussion point')
    .max(2000, 'Keep each point under 2000 characters'),
  // When it was discussed, 24-hour "HH:MM". A day can have several meetings (morning, evening, EOD…).
  time: z
    .string({ error: 'Choose the time of the discussion' })
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid time, expected HH:MM'),
  // Employee assigned to the point; null for nobody.
  assigneeId: z.uuid({ error: 'Invalid member' }).nullable().default(null),
})
