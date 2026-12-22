import { z } from 'zod'
import { emailField, optionalText } from './common.validation.js'

const uuid = (msg = 'Invalid id') => z.uuid({ error: msg })
const optionalEmail = emailField.nullish().or(z.literal('').transform(() => null))
const optionalDate = z
  .union([z.iso.date({ error: 'Enter a valid date' }), z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional()
const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z0-9]{13}$/, 'A GSTIN has 15 characters, e.g. 29ABCDE1234F1Z5')
  .nullish()
  .or(z.literal('').transform(() => null))
const website = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v || null))
  .pipe(z.url({ error: 'Enter a website like example.com' }).nullable())
  .nullish()

const STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']

const contactFields = {
  name: z.string({ error: 'Name is required' }).trim().min(1, 'Name is required').max(100),
  designation: optionalText(100),
  email: optionalEmail,
  phone: optionalText(30),
  notes: optionalText(500),
}

export const contactSchema = z.object({ ...contactFields, isPrimary: z.boolean().optional() })
export const contactUpdateSchema = contactSchema.partial()

const clientFields = {
  name: z.string({ error: 'Name is required' }).trim().min(1, 'Name is required').max(150),
  legalName: optionalText(200),
  industry: optionalText(80),
  website,
  email: optionalEmail,
  phone: optionalText(30),
  gstin,
  billingAddress: optionalText(500),
  city: optionalText(80),
  state: optionalText(80),
  country: optionalText(80),
  source: optionalText(80),
  notes: optionalText(5000),
  status: z.enum(['active', 'inactive', 'churned']),
  ownerId: uuid('Choose an owner').nullable(),
}

export const clientCreateSchema = z.object({
  ...clientFields,
  status: clientFields.status.default('active'),
  ownerId: clientFields.ownerId.optional(),
  // The first contact, added with the client.
  contact: z.object(contactFields).nullish(),
})
export const clientUpdateSchema = z.object(clientFields).partial()

const dealFields = {
  title: z.string({ error: 'Give the deal a name' }).trim().min(1, 'Give the deal a name').max(150),
  clientId: uuid('Choose a client').nullable(),
  company: optionalText(150),
  contact: optionalText(100),
  contactEmail: optionalEmail,
  contactPhone: optionalText(30),
  value: z.coerce.number({ error: 'Enter the value' }).min(0, 'The value can’t be negative').max(1e11).transform((n) => Math.round(n * 100) / 100),
  stage: z.enum(STAGES),
  probability: z.coerce.number().int().min(0, '0 to 100').max(100, '0 to 100'),
  expectedClose: optionalDate,
  source: optionalText(80),
  notes: optionalText(5000),
  lostReason: optionalText(500),
  ownerId: uuid('Choose an owner').nullable(),
}

export const dealCreateSchema = z.object(dealFields).partial().required({ title: true })
export const dealUpdateSchema = z.object(dealFields).partial()
export const dealListQuery = z.object({ closedDays: z.coerce.number().int().min(1).max(3650).default(90) })

export const activityCreateSchema = z.object({
  type: z.enum(['call', 'meeting', 'email', 'note', 'task']),
  subject: z.string({ error: 'Write what it was about' }).trim().min(1, 'Write what it was about').max(200),
  body: optionalText(5000),
  clientId: uuid('Invalid client').nullish(),
  dealId: uuid('Invalid deal').nullish(),
  // Set for a follow-up (something to do); left out for something that happened.
  dueAt: z.iso.datetime({ offset: true, error: 'Enter a valid date and time' }).nullish(),
  assigneeId: uuid('Invalid member').nullish(),
})

export const activityUpdateSchema = z
  .object({
    subject: z.string().trim().min(1).max(200),
    body: optionalText(5000),
    dueAt: z.iso.datetime({ offset: true }).nullable(),
    assigneeId: uuid('Invalid member').nullable(),
    done: z.boolean(),
  })
  .partial()

export const activityQuery = z.object({
  clientId: uuid().optional(),
  dealId: uuid().optional(),
  followUps: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  mine: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})
