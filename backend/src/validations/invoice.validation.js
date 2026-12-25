import { z } from 'zod'
import { STATE_NAMES } from '../services/invoiceCalc.js'
import { emailField, optionalText } from './common.validation.js'

const uuid = (msg = 'Invalid id') => z.uuid({ error: msg })
const isoDate = z.iso.date({ error: 'Enter a valid date' })
const optionalDate = z.union([isoDate, z.literal(''), z.null()]).transform((v) => v || null).optional()
const money = z.coerce.number({ error: 'Enter an amount' }).min(0, 'Can’t be negative').max(1e11).transform((n) => Math.round(n * 100) / 100)
const state = z.enum(STATE_NAMES, { error: 'Choose a state' })

export const item = z.object({
  description: z.string({ error: 'Describe the item' }).trim().min(1, 'Describe the item').max(200),
  details: optionalText(1000),
  hsn: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'HSN/SAC is 4 to 8 digits')
    .nullish()
    .or(z.literal('').transform(() => null)),
  quantity: z.coerce.number({ error: 'Enter a quantity' }).positive('Quantity must be more than 0').max(1e7),
  unit: optionalText(20),
  rate: money,
  discountPct: z.coerce.number().min(0).max(100).default(0),
  gstRate: z.coerce.number().min(0).max(100).default(18),
})
const items = z.array(item).min(1, 'Add at least one item').max(200, 'At most 200 items')

const fields = {
  clientId: uuid('Choose a client'),
  projectId: uuid('Invalid project').nullable(),
  proposalId: uuid('Invalid proposal').nullable(),
  title: optionalText(150),
  issueDate: isoDate,
  dueDate: isoDate,
  placeOfSupply: state,
  items,
  notes: optionalText(2000),
  terms: optionalText(3000),
}

export const createSchema = z
  .object(fields)
  .partial()
  .required({ clientId: true, items: true })
  .refine((v) => !v.issueDate || !v.dueDate || v.dueDate >= v.issueDate, { error: 'The due date can’t be before the invoice date', path: ['dueDate'] })
export const updateSchema = z
  .object(fields)
  .partial()
  .refine((v) => !v.issueDate || !v.dueDate || v.dueDate >= v.issueDate, { error: 'The due date can’t be before the invoice date', path: ['dueDate'] })

export const listQuery = z.object({ clientId: uuid().optional() })

export const sendSchema = z.object({
  to: z.array(emailField).max(10).optional(),
  cc: z.array(emailField).max(10).default([]),
  message: z.string().trim().max(5000).optional(),
})

export const paymentSchema = z
  .object({
    date: isoDate.optional(),
    amount: money,
    tds: money.default(0),
    mode: z.enum(['upi', 'bank_transfer', 'cheque', 'cash', 'card', 'other']).default('bank_transfer'),
    reference: optionalText(100),
    note: optionalText(500),
  })
  .refine((v) => v.amount + v.tds > 0, { error: 'Enter the amount received', path: ['amount'] })

export const creditNoteSchema = z
  .object({
    reason: z.string({ error: 'Give a reason' }).trim().min(2, 'Give a reason').max(300),
    full: z.boolean().default(false),
    items: z.array(item).max(200).optional(),
    date: isoDate.optional(),
  })
  .refine((v) => v.full || (v.items && v.items.length > 0), { error: 'Add what is being credited', path: ['items'] })

export const fromProposalSchema = z.object({
  proposalId: uuid('Choose a proposal'),
  percent: z.coerce.number().min(1, '1 to 100').max(100, '1 to 100').default(100),
})

export const bulkCreateSchema = z
  .object({
    clientIds: z.array(uuid('Invalid client')).min(1, 'Choose at least one client').max(500),
    items: items.optional(),
    perClient: z.record(z.string(), items).optional(),
    projectByClient: z.record(z.string(), uuid()).optional(),
    issueDate: isoDate.optional(),
    dueDays: z.coerce.number().int().min(0).max(365).optional(),
    title: optionalText(150),
    notes: optionalText(2000),
  })
  .refine((v) => v.items || v.perClient, { error: 'Add the items to invoice', path: ['items'] })

export const bulkSendSchema = z.object({
  ids: z.array(uuid('Invalid invoice')).min(1, 'Choose invoices').max(200, 'At most 200 at a time'),
  markOnly: z.boolean().default(false),
})

export const statementQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() })
export const statementSendSchema = z.object({ to: z.array(emailField).max(10).optional(), message: z.string().trim().max(5000).optional() })

const recurringFields = {
  clientId: uuid('Choose a client'),
  projectId: uuid('Invalid project').nullable(),
  title: z.string({ error: 'Name it' }).trim().min(1, 'Name it').max(150),
  items,
  frequency: z.enum(['monthly', 'quarterly', 'half_yearly', 'yearly']),
  nextDate: isoDate,
  endDate: optionalDate,
  dueDays: z.coerce.number().int().min(0).max(365),
  autoSend: z.boolean(),
  active: z.boolean(),
  notes: optionalText(2000),
}
export const recurringCreateSchema = z
  .object(recurringFields)
  .partial()
  .required({ clientId: true, title: true, items: true, nextDate: true })
export const recurringUpdateSchema = z.object(recurringFields).partial()

const optionalPattern = (re, msg) => z.string().trim().toUpperCase().regex(re, msg).nullish().or(z.literal('').transform(() => null))
const startNumber = z.coerce.number('Enter a whole number').int('Enter a whole number').min(1, 'Numbers start at 1').max(999999, 'Enter a number up to 999999')

export const settingsSchema = z
  .object({
    legalName: optionalText(200),
    gstin: optionalPattern(/^\d{2}[A-Z0-9]{13}$/, 'A GSTIN has 15 characters, e.g. 29ABCDE1234F1Z5'),
    pan: optionalPattern(/^[A-Z]{5}\d{4}[A-Z]$/, 'A PAN looks like ABCDE1234F'),
    state: state.nullable(),
    address: optionalText(500),
    email: emailField.nullish().or(z.literal('').transform(() => null)),
    phone: optionalText(30),
    bankName: optionalText(100),
    accountName: optionalText(150),
    accountNumber: optionalText(40),
    ifsc: optionalPattern(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'An IFSC looks like HDFC0001234'),
    branch: optionalText(100),
    upiId: z
      .string()
      .trim()
      .regex(/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/, 'A UPI ID looks like name@bank')
      .nullish()
      .or(z.literal('').transform(() => null)),
    prefix: z.string().trim().min(1).max(10),
    cnPrefix: z.string().trim().min(1).max(10),
    nextNumber: startNumber,
    cnNextNumber: startNumber,
    dueDays: z.coerce.number().int().min(0).max(365),
    terms: optionalText(3000),
    notes: optionalText(2000),
    templateId: uuid('Invalid template').nullable(),
    emailMessage: optionalText(5000),
    remindersOn: z.boolean(),
    reminderDays: z
      .array(z.coerce.number().int().min(1).max(365))
      .max(6, 'At most 6 reminders')
      .transform((l) => [...new Set(l)].sort((a, b) => a - b)),
  })
  .partial()

export const tokenParam = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/, 'This invoice link isn’t valid') })
export const clientIdParam = z.object({ clientId: uuid('Invalid client') })
