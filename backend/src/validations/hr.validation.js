import { z } from 'zod'
import { optionalText } from './common.validation.js'

const isoDate = z.iso.date({ error: 'Enter a valid date' })
// "" or null clears a date.
const optionalDate = z
  .union([isoDate, z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional()
const uuid = (msg = 'Invalid id') => z.uuid({ error: msg })

const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'intern', 'contract', 'consultant']
const STATUSES = ['probation', 'confirmed', 'notice_period', 'exited']
const EXIT_TYPES = ['resigned', 'terminated', 'contract_ended', 'retired', 'absconded', 'other']
const OWNERS = ['hr', 'it', 'manager', 'employee']
const LETTER_KINDS = ['offer', 'appointment', 'confirmation', 'relieving', 'experience', 'other']
export const FILE_CATEGORIES = ['id_proof', 'address_proof', 'education', 'experience', 'signed_letter', 'photo', 'other']

const taskTemplate = z.object({
  title: z.string().trim().min(1, 'Give the task a name').max(200, 'Keep the task short'),
  owner: z.enum(OWNERS),
  dueDays: z.coerce.number().int().min(-365).max(365),
})

export const settingsSchema = z
  .object({
    probationMonths: z.coerce.number().int().min(0, 'At least 0').max(24, 'At most 24 months'),
    noticePeriodDays: z.coerce.number().int().min(0).max(365, 'At most 365 days'),
    onboardingTasks: z.array(taskTemplate).max(50, 'At most 50 tasks'),
    offboardingTasks: z.array(taskTemplate).max(50, 'At most 50 tasks'),
    letterTemplates: z.partialRecord(z.enum(LETTER_KINDS), uuid('Invalid template').nullable()),
  })
  .partial()

export const employeeUpdateSchema = z.object({
  // Team profile (any date allowed here, so HR can add joiners in advance)
  work: z
    .object({
      designation: optionalText(100),
      department: optionalText(100),
      dateOfJoining: optionalDate,
      reportsToId: uuid('Invalid manager').nullable().optional(),
    })
    .partial()
    .optional(),
  ids: z.object({ employeeCode: optionalText(40) }).partial().optional(),
  employment: z
    .object({
      employmentType: z.enum(EMPLOYMENT_TYPES),
      status: z.enum(STATUSES),
      probationEndDate: optionalDate,
      confirmationDate: optionalDate,
      noticePeriodDays: z.coerce.number().int().min(0).max(365).nullable(),
      resignationDate: optionalDate,
      lastWorkingDay: optionalDate,
      exitType: z.enum(EXIT_TYPES).nullable(),
      exitReason: optionalText(1000),
      rehireEligible: z.boolean().nullable(),
    })
    .partial()
    .optional(),
  private: z
    .object({
      pan: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'A PAN looks like ABCDE1234F')
        .nullish()
        .or(z.literal('').transform(() => null)),
      bankName: optionalText(80),
      bankAccount: optionalText(40),
      ifscCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'An IFSC code looks like HDFC0001234')
        .nullish()
        .or(z.literal('').transform(() => null)),
      personalEmail: z.email({ error: 'Enter a valid email' }).nullish().or(z.literal('').transform(() => null)),
      bloodGroup: optionalText(5),
      currentAddress: optionalText(500),
      permanentAddress: optionalText(500),
      aadhaarLast4: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'Only the last 4 digits')
        .nullish()
        .or(z.literal('').transform(() => null)),
      uan: z
        .string()
        .trim()
        .regex(/^\d{12}$/, 'A UAN has 12 digits')
        .nullish()
        .or(z.literal('').transform(() => null)),
      esicNumber: optionalText(20),
    })
    .partial()
    .optional(),
})

export const confirmSchema = z.object({ confirmationDate: isoDate })

export const exitSchema = z.object({
  exitType: z.enum(EXIT_TYPES),
  resignationDate: isoDate,
  lastWorkingDay: isoDate,
  exitReason: optionalText(1000),
  startChecklist: z.boolean().default(true),
})

export const completeExitSchema = z.object({
  rehireEligible: z.boolean().nullable().optional(),
  deactivate: z.boolean().default(false),
})

export const checklistCreateSchema = z.object({ userId: uuid('Choose an employee'), kind: z.enum(['onboarding', 'offboarding']) })
export const checklistQuery = z.object({
  kind: z.enum(['onboarding', 'offboarding']).optional(),
  status: z.enum(['open', 'done', 'all']).default('open'),
})

export const taskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    done: z.boolean(),
    assigneeId: uuid('Invalid member').nullable(),
    dueDate: optionalDate,
    note: optionalText(1000),
  })
  .partial()

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, 'Give the task a name').max(200),
  owner: z.enum(OWNERS).default('hr'),
  assigneeId: uuid('Invalid member').nullable().optional(),
  dueDate: optionalDate,
})

export const letterSchema = z.object({ kind: z.enum(LETTER_KINDS), templateId: uuid('Choose a template').nullish() })

export const fileQuery = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'The file needs a name')
    .max(200, 'The file name is too long')
    // Keeps the name safe in a Content-Disposition header.
    .transform((s) => s.replace(/[^\w.\- ()[\]]+/g, '_')),
  category: z.enum(FILE_CATEGORIES).default('other'),
  note: optionalText(300),
})

export const userIdParam = z.object({ userId: uuid('Invalid employee') })
