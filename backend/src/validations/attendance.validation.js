import { z } from 'zod'

const isoDate = z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' })

export const monthQuery = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Invalid month, expected YYYY-MM')
    .optional(),
})

export const dateQuery = z.object({ date: isoDate.optional() })

export const networkSchema = z.object({
  label: z
    .string({ error: 'Give the network a name' })
    .trim()
    .min(2, 'Give the network a name, e.g. "Head office Wi-Fi"')
    .max(80, 'Keep the name under 80 characters'),
  // A single IP or a CIDR range; parsed and checked in the service.
  address: z.string({ error: 'Enter the office IP address' }).trim().min(2, 'Enter the office IP address').max(60),
})

const isTimeZone = (tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export const settingsSchema = z.object({
  timeZone: z
    .string({ error: 'Choose a time zone' })
    .trim()
    .refine(isTimeZone, 'Choose a valid time zone, e.g. Asia/Kolkata'),
})
