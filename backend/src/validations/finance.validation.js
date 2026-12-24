import { z } from 'zod'
import { optionalText } from './common.validation.js'

const uuid = z.uuid({ error: 'Invalid id' })
const isoDate = z.iso.date({ error: 'Enter a valid date' })
const money = z.coerce.number({ error: 'Enter an amount' }).min(0, 'Amount can’t be negative').max(1e10)
const modes = z.enum(['upi', 'bank_transfer', 'cheque', 'cash', 'card', 'other'])

export const idParam = z.object({ id: uuid })
export const fileQuery = z.object({ name: z.string().trim().min(1).max(200) })
export const periodQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() })

const expenseFields = {
  date: isoDate,
  description: z.string().trim().min(1, 'Describe the expense').max(300),
  vendor: optionalText(200),
  category: z.string().trim().min(1, 'Choose a category').max(40),
  amount: money.refine((v) => v > 0, 'Enter an amount'),
  gstAmount: money.default(0),
  paymentMode: modes.nullish(),
  reference: optionalText(100),
  clientId: uuid.nullish(),
  projectId: uuid.nullish(),
  billable: z.boolean().default(false),
  notes: optionalText(2000),
}
export const expenseCreateSchema = z.object({ ...expenseFields, kind: z.enum(['company', 'claim']).default('claim') })
export const expenseUpdateSchema = z.object(expenseFields).partial()
export const expenseListQuery = z.object({
  mine: z.stringbool().optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'reimbursed']).optional(),
  kind: z.enum(['company', 'claim']).optional(),
  clientId: uuid.optional(),
  projectId: uuid.optional(),
  category: z.string().max(40).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  q: z.string().trim().max(100).optional(),
})
export const reviewSchema = z.object({ decision: z.enum(['approved', 'rejected']), note: optionalText(500) })
export const reimburseSchema = z.object({ paymentMode: modes.nullish(), reference: optionalText(100) })

const billFields = {
  supplierId: uuid.nullish(),
  vendorName: optionalText(200),
  saveSupplier: z.boolean().default(false),
  billNumber: optionalText(60),
  billDate: isoDate,
  dueDate: isoDate.nullish(),
  description: z.string().trim().min(1, 'Describe the bill').max(300),
  category: z.string().trim().min(1, 'Choose a category').max(40),
  subtotal: money.refine((v) => v > 0, 'Enter the amount'),
  gstAmount: money.default(0),
  clientId: uuid.nullish(),
  projectId: uuid.nullish(),
  billable: z.boolean().default(false),
  purchaseOrderId: uuid.nullish(),
  notes: optionalText(2000),
}
export const billCreateSchema = z.object(billFields)
export const billUpdateSchema = z.object(billFields).partial()
export const billListQuery = z.object({
  status: z.enum(['open', 'partially_paid', 'paid', 'cancelled', 'unpaid']).optional(),
  clientId: uuid.optional(),
  projectId: uuid.optional(),
  supplierId: uuid.optional(),
  q: z.string().trim().max(100).optional(),
})
export const billPaymentSchema = z.object({
  date: isoDate,
  amount: money,
  tds: money.default(0),
  mode: modes.default('bank_transfer'),
  reference: optionalText(100),
  note: optionalText(500),
}).refine((v) => v.amount + v.tds > 0, { message: 'Enter the amount paid', path: ['amount'] })

export const budgetsSchema = z.object({ budgets: z.array(z.object({ category: z.string().max(40), monthlyLimit: money.nullish() })).max(50) })
export const projectBudgetSchema = z.object({ budget: money })
export const billToClientSchema = z.object({
  expenseIds: z.array(uuid).max(200).default([]),
  billIds: z.array(uuid).max(200).default([]),
  markupPct: z.coerce.number().min(0).max(500).default(0),
  gstRate: z.coerce.number().min(0).max(28).default(18),
})
