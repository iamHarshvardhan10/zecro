import { z } from 'zod'
import { emailField, optionalText } from './common.validation.js'

const uuid = (msg = 'Invalid id') => z.uuid({ error: msg })
const optionalDate = z
  .union([z.iso.date({ error: 'Enter a valid date' }), z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional()
const optionalEmail = emailField.nullish().or(z.literal('').transform(() => null))

const item = z.object({
  description: z.string({ error: 'Describe the item' }).trim().min(1, 'Describe the item').max(200, 'Keep the item short; put more in its details'),
  details: optionalText(1000),
  quantity: z.coerce.number({ error: 'Enter a quantity' }).positive('Quantity must be more than 0').max(1e7),
  unit: optionalText(20),
  rate: z.coerce.number({ error: 'Enter the rate' }).min(0, 'The rate can’t be negative').max(1e10),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  discountPct: z.coerce.number().min(0, '0 to 100').max(100, '0 to 100').default(0),
})

const fields = {
  title: z.string({ error: 'Give the proposal a title' }).trim().min(1, 'Give the proposal a title').max(150),
  clientId: uuid('Choose a client').nullable(),
  dealId: uuid('Choose a deal').nullable(),
  recipientName: optionalText(100),
  recipientEmail: optionalEmail,
  templateId: uuid('Choose a template').nullable(),
  validUntil: optionalDate,
  items: z.array(item).min(1, 'Add at least one item to price').max(100, 'At most 100 items'),
}

export const createSchema = z.object(fields).partial().required({ title: true, items: true })
export const updateSchema = z.object(fields).partial()

export const sendSchema = z.object({
  to: z.array(emailField).min(1, 'Add the client’s email').max(10, 'At most 10 addresses'),
  cc: z.array(emailField).max(10).default([]),
  subject: optionalText(200),
  message: z.string().trim().max(5000).optional(),
})

export const outcomeSchema = z.object({
  outcome: z.enum(['accepted', 'declined']),
  name: optionalText(100),
  reason: optionalText(500),
})

export const settingsSchema = z
  .object({
    prefix: z.string().trim().min(1, 'Give a prefix').max(10, 'Keep the prefix short'),
    validityDays: z.coerce.number().int().min(1, 'At least 1 day').max(365, 'At most 365 days'),
    reminderDays: z.coerce.number().int().min(0).max(60, 'At most 60 days'),
    templateId: uuid('Invalid template').nullable(),
    emailMessage: optionalText(5000),
  })
  .partial()

export const sectionSchema = z.object({
  title: z.string({ error: 'Give the section a name' }).trim().min(1, 'Give the section a name').max(100),
  content: z.string().max(500000, 'That section is too large'),
})
export const sectionUpdateSchema = sectionSchema.partial()

// The client's link
export const tokenParam = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/, 'This proposal link isn’t valid') })
export const acceptSchema = z.object({
  name: z.string({ error: 'Type your full name to sign' }).trim().min(2, 'Type your full name to sign').max(100),
  email: optionalEmail,
  agree: z.literal(true, { error: 'Tick the box to accept the proposal' }),
})
export const declineSchema = z.object({ reason: optionalText(1000) })
