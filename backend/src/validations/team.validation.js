import { z } from 'zod'
import { optionalText } from './common.validation.js'

// "" or null clears a date.
const optionalDate = z
  .union([z.iso.date({ error: 'Enter a valid date' }), z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional()

const notInFuture = (field) => (v) => !v[field] || v[field] <= new Date().toISOString().slice(0, 10)

const phone = z
  .string()
  .trim()
  .max(30, 'Phone number is too long')
  .regex(/^[0-9+()\-\s]*$/, 'Use digits, spaces and + ( ) - only')
  .transform((v) => v || null)
  .nullish()

const workFields = {
  designation: optionalText(100),
  department: optionalText(100),
  dateOfJoining: optionalDate,
}

// What a member fills in for themselves (Settings → My profile). Reporting line is set by admins.
export const myProfileSchema = z
  .object({
    ...workFields,
    experienceYears: z.number().int().min(0).max(60, 'That seems too long').nullish(),
    experienceMonths: z.number().int().min(0).max(11, 'Months must be 0–11').nullish(),
    phone,
    location: optionalText(100),
    bio: optionalText(500),
    skills: z.array(z.string().trim().min(1).max(40, 'Keep each skill under 40 characters')).max(20, 'Add at most 20 skills').optional(),
    linkedinUrl: z
      .union([z.url({ error: 'Enter a full link, starting with https://' }), z.literal(''), z.null()])
      .transform((v) => v || null)
      .optional(),
    dateOfBirth: optionalDate,
    emergencyContactName: optionalText(100),
    emergencyContactPhone: phone,
  })
  .refine(notInFuture('dateOfBirth'), { error: 'Date of birth cannot be in the future', path: ['dateOfBirth'] })
  .refine(notInFuture('dateOfJoining'), { error: 'Joining date cannot be in the future', path: ['dateOfJoining'] })

// What an admin sets for any member on the Team page.
export const teamMemberSchema = z
  .object({
    ...workFields,
    reportsToId: z.uuid({ error: 'Invalid member' }).nullable().optional(),
  })
  .refine(notInFuture('dateOfJoining'), { error: 'Joining date cannot be in the future', path: ['dateOfJoining'] })
