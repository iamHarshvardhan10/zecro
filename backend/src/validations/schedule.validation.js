import { z } from 'zod'
import { isValidTimeZone } from '../utils/recurrence.js'
import { optionalText } from './common.validation.js'

export const EVENT_TYPES = ['meeting', 'work', 'deadline', 'call', 'site_visit', 'personal']
export const RECURRENCES = ['none', 'daily', 'weekdays', 'weekly', 'monthly']
export const MAX_REMINDER_MINUTES = 7 * 24 * 60 // one week

const instant = z.iso.datetime({ offset: true, error: 'Invalid date and time' }).transform((v) => new Date(v))

export const rangeQuery = z
  .object({ from: instant, to: instant })
  .refine((v) => v.from < v.to, { error: '"from" must be before "to"', path: ['to'] })
  .refine((v) => v.to - v.from <= 62 * 24 * 60 * 60 * 1000, { error: 'Ask for at most 62 days at a time', path: ['to'] })

export const upcomingQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(5),
  days: z.coerce.number().int().min(1).max(60).default(14),
})

export const eventSchema = z
  .object({
    title: z.string({ error: 'Give the event a title' }).trim().min(1, 'Give the event a title').max(200, 'Keep the title under 200 characters'),
    type: z.enum(EVENT_TYPES, { error: 'Choose the kind of event' }),
    description: optionalText(5000),
    location: optionalText(300),
    meetingUrl: z
      .string()
      .trim()
      .max(1000)
      .transform((v) => v || null)
      .pipe(z.url({ protocol: /^https?$/, error: 'Enter a link starting with http:// or https://' }).nullable())
      .nullish(),
    startsAt: instant,
    // Ignored for a deadline (it is a moment: endsAt = startsAt).
    endsAt: instant.nullish(),
    allDay: z.boolean().default(false),
    timeZone: z
      .string()
      .trim()
      .default('UTC')
      .refine(isValidTimeZone, 'Unknown time zone'),
    reminders: z
      .array(z.number().int().min(0).max(MAX_REMINDER_MINUTES, 'Reminders can be at most a week before'))
      .max(5, 'At most 5 reminders')
      .default([])
      .transform((list) => [...new Set(list)].sort((a, b) => b - a)),
    recurrence: z.enum(RECURRENCES).default('none'),
    recurrenceUntil: instant.nullish(),
    sendInvite: z.boolean().default(true),
  })
  .refine((v) => v.type === 'deadline' || (v.endsAt && v.endsAt > v.startsAt), {
    error: 'The end must be after the start',
    path: ['endsAt'],
  })
  .refine((v) => v.type === 'deadline' || !v.endsAt || v.endsAt - v.startsAt <= 31 * 24 * 60 * 60 * 1000, {
    error: 'An event can last at most 31 days',
    path: ['endsAt'],
  })
  .refine((v) => v.recurrence === 'none' || !v.recurrenceUntil || v.recurrenceUntil >= v.startsAt, {
    error: 'The repeat must end after the first occurrence',
    path: ['recurrenceUntil'],
  })
  .transform((v) => ({
    ...v,
    endsAt: v.type === 'deadline' ? v.startsAt : v.endsAt,
    recurrenceUntil: v.recurrence === 'none' ? null : (v.recurrenceUntil ?? null),
  }))

export const completeSchema = z.object({ completed: z.boolean({ error: 'Say whether it is done' }) })

export const deleteQuery = z.object({
  // Send the "removed" email with a cancel invite (default: when the event had invites on).
  notify: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
})
