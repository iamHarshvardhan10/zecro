import { z } from 'zod'
import { emailField, optionalText } from './common.validation.js'

export const CATEGORIES = ['proposal', 'quotation', 'invoice', 'salary_slip', 'offer_letter', 'contract', 'letter', 'other']

// Editor HTML. Images are embedded, so a body can be a few MB; it is sanitized in the service.
const html = (maxMb) =>
  z.string().max(maxMb * 1024 * 1024, `Too large: keep it under ${maxMb} MB (use smaller images)`)

const margin = z.coerce.number({ error: 'Enter a margin in mm' }).min(0, 'Margins cannot be negative').max(80, 'At most 80 mm')

export const pageSchema = z.object({
  size: z.enum(['A4', 'Letter', 'Legal']).default('A4'),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  margins: z.object({ top: margin, right: margin, bottom: margin, left: margin }),
})

// Custom fill-in fields of a template. Built-in fields (org.name, today…) are dotted and not declared.
const fieldSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Field keys use lowercase letters, numbers and _ (e.g. client_name)')
    .refine((k) => k !== 'page' && k !== 'numpages', 'This key is reserved for page numbers'),
  label: z.string().trim().min(1, 'Give the field a label').max(60, 'Keep the label short'),
  type: z.enum(['text', 'multiline', 'number', 'date']).default('text'),
  defaultValue: z.string().max(2000).default(''),
})

const fieldsSchema = z
  .array(fieldSchema)
  .max(60, 'At most 60 fields')
  .refine((fields) => new Set(fields.map((f) => f.key)).size === fields.length, 'Two fields have the same key')

const name = (what) =>
  z
    .string({ error: `Give the ${what} a name` })
    .trim()
    .min(1, `Give the ${what} a name`)
    .max(150, 'Keep the name under 150 characters')

// Updates send only what changed, so these have no defaults (a default would overwrite saved content).
const body = {
  category: z.enum(CATEGORIES),
  content: html(10),
  header: html(2),
  footer: html(2),
  page: pageSchema,
  fields: fieldsSchema,
}
const bodyDefaults = {
  category: body.category.default('other'),
  content: body.content.default(''),
  header: body.header.default(''),
  footer: body.footer.default(''),
  page: body.page.optional(),
  fields: body.fields.default([]),
}

export const templateCreateSchema = z.object({ name: name('template'), description: optionalText(300), ...bodyDefaults })
export const templateUpdateSchema = z.object({ name: name('template'), description: optionalText(300), ...body }).partial()

export const documentCreateSchema = z.object({
  title: name('document'),
  templateId: z.uuid({ error: 'Invalid template' }).nullish(),
  ...bodyDefaults,
})
export const documentUpdateSchema = z.object({ title: name('document'), ...body }).partial()

export const listQuery = z.object({ category: z.enum(CATEGORIES).optional() })

const emails = (max) =>
  z
    .array(emailField)
    .max(max, `At most ${max} addresses`)
    .transform((list) => [...new Set(list)])

export const sendSchema = z.object({
  to: emails(20).refine((list) => list.length > 0, 'Add at least one recipient'),
  cc: emails(20).default([]),
  subject: z.string().trim().min(1, 'Write a subject').max(200, 'Keep the subject under 200 characters'),
  message: z.string().trim().min(1, 'Write a message').max(5000, 'Keep the message under 5000 characters'),
  formats: z
    .array(z.enum(['pdf', 'docx']))
    .min(1, 'Attach at least one format')
    .transform((list) => [...new Set(list)])
    .default(['pdf', 'docx']),
})
