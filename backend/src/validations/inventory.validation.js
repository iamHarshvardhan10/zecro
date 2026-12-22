import { z } from 'zod'
import { emailField, optionalText } from './common.validation.js'

const uuid = (msg = 'Invalid id') => z.uuid({ error: msg })
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31')
const optionalDate = isoDate.nullish().or(z.literal('').transform(() => null))
const qty = (label = 'Quantity') =>
  z.coerce
    .number({ error: `Enter a ${label.toLowerCase()}` })
    .positive(`${label} must be more than 0`)
    .max(1e9, `${label} is too large`)
    .transform((n) => Math.round(n * 1000) / 1000)
const nonNegQty = (label = 'Quantity') =>
  z.coerce
    .number({ error: `Enter a ${label.toLowerCase()}` })
    .min(0, `${label} cannot be negative`)
    .max(1e9, `${label} is too large`)
    .transform((n) => Math.round(n * 1000) / 1000)
const money = z.coerce
  .number({ error: 'Enter an amount' })
  .min(0, 'Amounts cannot be negative')
  .max(1e10, 'That amount is too large')
  .transform((n) => Math.round(n * 100) / 100)
const gstRate = z.coerce.number({ error: 'Enter the GST rate' }).min(0, 'GST cannot be negative').max(100, 'At most 100%')
const name = (label, max = 120) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long`)
const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z0-9]{13}$/, 'A GSTIN has 15 characters, e.g. 29ABCDE1234F1Z5')
  .nullish()
  .or(z.literal('').transform(() => null))
const batchNo = z.string().trim().max(60, 'Batch number is too long').nullish()

// ---------- Settings ----------

export const settingsSchema = z
  .object({
    lowStockEmails: z.boolean(),
    alertEmails: z.array(emailField).max(10, 'At most 10 addresses').transform((l) => [...new Set(l)]),
    expiryAlertDays: z.coerce.number().int().min(1, 'At least 1 day').max(365, 'At most 365 days'),
    poPrefix: z.string().trim().min(1, 'Give a prefix').max(10, 'Keep the prefix short'),
    nextPoNumber: z.coerce.number().int().min(1).max(1e8),
    assetPrefix: z.string().trim().min(1, 'Give a prefix').max(10, 'Keep the prefix short'),
    nextAssetNumber: z.coerce.number().int().min(1).max(1e8),
    gstin,
    poTerms: optionalText(3000),
  })
  .partial()

// ---------- Locations & suppliers ----------

export const locationSchema = z.object({
  name: name('Name', 80),
  code: optionalText(20),
  address: optionalText(500),
  isDefault: z.boolean().optional(),
})
export const locationUpdateSchema = locationSchema.partial().extend({ archived: z.boolean().optional() })

export const supplierSchema = z.object({
  name: name('Name'),
  contactName: optionalText(100),
  email: emailField.nullish().or(z.literal('').transform(() => null)),
  phone: optionalText(40),
  gstin,
  address: optionalText(500),
  paymentTerms: optionalText(80),
  notes: optionalText(2000),
})
export const supplierUpdateSchema = supplierSchema.partial().extend({ archived: z.boolean().optional() })

// ---------- Items ----------

const itemFields = {
  kind: z.enum(['stock', 'asset']).default('stock'),
  sku: z
    .string({ error: 'SKU is required' })
    .trim()
    .min(1, 'SKU is required')
    .max(60, 'SKU is too long')
    .regex(/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/, 'Use letters, numbers, - _ . / in the SKU')
    // Stored in capitals so "pap-a4" and "PAP-A4" can't both exist.
    .transform((s) => s.toUpperCase()),
  name: name('Name', 150),
  category: optionalText(60),
  unit: z.string().trim().min(1, 'Unit is required').max(20, 'Keep the unit short').default('pcs'),
  description: optionalText(2000),
  hsnCode: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'HSN/SAC codes are 4 to 8 digits')
    .nullish()
    .or(z.literal('').transform(() => null)),
  gstRate: gstRate.default(18),
  costPrice: money.default(0),
  sellingPrice: money.nullish(),
  reorderLevel: nonNegQty('Reorder level').nullish(),
  reorderQty: nonNegQty('Reorder quantity').nullish(),
  trackBatches: z.boolean().default(false),
  preferredSupplierId: uuid('Invalid supplier').nullish(),
}

export const itemCreateSchema = z.object({
  ...itemFields,
  openingStock: z
    .object({
      locationId: uuid('Choose a location'),
      quantity: nonNegQty('Opening stock'),
      unitCost: money.nullish(),
      batchNo,
      expiryDate: optionalDate,
    })
    .nullish(),
})

// No defaults here: a field left out of an edit stays as it is.
export const itemUpdateSchema = z
  .object({
    ...itemFields,
    kind: z.enum(['stock', 'asset']),
    unit: z.string().trim().min(1, 'Unit is required').max(20, 'Keep the unit short'),
    gstRate,
    costPrice: money,
    trackBatches: z.boolean(),
    archived: z.boolean(),
  })
  .partial()

// ---------- Stock operations ----------

const common = { reference: optionalText(80), note: optionalText(500) }

export const receiveSchema = z.object({
  itemId: uuid('Choose an item'),
  locationId: uuid('Choose a location'),
  quantity: qty(),
  unitCost: money.nullish(),
  batchNo,
  expiryDate: optionalDate,
  ...common,
})

export const issueSchema = z.object({
  itemId: uuid('Choose an item'),
  locationId: uuid('Choose a location'),
  quantity: qty(),
  batchId: uuid('Invalid batch').nullish(),
  ...common,
})

export const adjustSchema = z.object({
  itemId: uuid('Choose an item'),
  locationId: uuid('Choose a location'),
  countedQuantity: nonNegQty('Counted quantity'),
  batchId: uuid('Invalid batch').nullish(),
  batchNo,
  expiryDate: optionalDate,
  ...common,
})

export const transferSchema = z.object({
  itemId: uuid('Choose an item'),
  fromLocationId: uuid('Choose where it comes from'),
  toLocationId: uuid('Choose where it goes'),
  quantity: qty(),
  batchId: uuid('Invalid batch').nullish(),
  ...common,
})

const movementTypes = ['opening', 'receipt', 'po_receipt', 'issue', 'adjustment', 'transfer_out', 'transfer_in']

export const movementQuery = z.object({
  itemId: uuid().optional(),
  locationId: uuid().optional(),
  type: z.enum(movementTypes).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
})

// ---------- CSV import ----------

const yes = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['yes', 'y', 'true', '1'].includes(v.trim().toLowerCase())))

export const importSchema = z.object({
  dryRun: z.boolean().default(true),
  locationId: uuid('Choose a location').nullish(),
  rows: z
    .array(
      z.object({
        sku: itemFields.sku,
        name: itemFields.name,
        kind: z.enum(['stock', 'asset']).optional().catch(undefined),
        category: itemFields.category,
        unit: z.string().trim().max(20).optional().transform((v) => v || undefined),
        hsnCode: itemFields.hsnCode,
        gstRate: gstRate.optional(),
        costPrice: money.optional(),
        sellingPrice: money.nullish(),
        reorderLevel: nonNegQty('Reorder level').nullish(),
        reorderQty: nonNegQty('Reorder quantity').nullish(),
        trackBatches: yes.optional(),
        preferredSupplier: z.string().trim().max(120).nullish().transform((v) => v || null),
        description: itemFields.description,
        openingStock: nonNegQty('Opening stock').nullish(),
        batchNo,
        expiryDate: optionalDate,
      }),
    )
    .min(1, 'The file has no rows')
    .max(5000, 'Import at most 5000 items at a time'),
})

// ---------- Purchase orders ----------

const poLine = z.object({
  id: uuid().optional(),
  itemId: uuid('Choose an item'),
  description: optionalText(300),
  quantity: qty(),
  unitCost: money.nullish(),
  gstRate: gstRate.nullish(),
})

export const poCreateSchema = z.object({
  supplierId: uuid('Choose a supplier'),
  locationId: uuid('Choose where it is delivered'),
  orderDate: isoDate,
  expectedDate: optionalDate,
  notes: optionalText(3000),
  lines: z.array(poLine).min(1, 'Add at least one item').max(200, 'At most 200 lines'),
})

export const poUpdateSchema = poCreateSchema.partial()

export const poListQuery = z.object({
  status: z.enum(['draft', 'sent', 'partially_received', 'received', 'cancelled']).optional(),
})

export const poReceiveSchema = z.object({
  reference: optionalText(80), // supplier's invoice / delivery challan number
  note: optionalText(500),
  lines: z
    .array(
      z.object({
        lineId: uuid(),
        quantity: nonNegQty(),
        batchNo,
        expiryDate: optionalDate,
        serialNumbers: z.array(z.string().trim().max(100)).max(1000).optional(),
      }),
    )
    .min(1, 'Nothing to receive')
    .refine((l) => l.some((x) => x.quantity > 0), 'Enter the quantity received for at least one item'),
})

export const poSendSchema = z.object({
  to: z.array(emailField).max(10, 'At most 10 addresses').optional(),
  cc: z.array(emailField).max(10, 'At most 10 addresses').default([]),
  message: z.string().trim().max(5000).optional(),
})

// ---------- Assets ----------

const condition = z.enum(['new', 'good', 'fair', 'poor', 'damaged'])

export const assetCreateSchema = z.object({
  itemId: uuid('Choose an asset item'),
  count: z.coerce.number().int().min(1).max(200).optional(),
  serialNumbers: z.array(z.string().trim().max(100)).max(200).optional(),
  assetTag: optionalText(40),
  condition: condition.optional(),
  locationId: uuid('Invalid location').nullish(),
  purchaseDate: optionalDate,
  purchaseCost: money.nullish(),
  warrantyUntil: optionalDate,
  notes: optionalText(2000),
})

export const assetUpdateSchema = z
  .object({
    assetTag: z.string().trim().min(1, 'Asset tag is required').max(40),
    serialNumber: optionalText(100),
    condition,
    locationId: uuid('Invalid location').nullish(),
    purchaseDate: optionalDate,
    purchaseCost: money.nullish(),
    warrantyUntil: optionalDate,
    notes: optionalText(2000),
  })
  .partial()

export const assetListQuery = z.object({
  status: z.enum(['available', 'assigned', 'in_repair', 'retired', 'lost']).optional(),
  itemId: uuid().optional(),
  assignedToId: uuid().optional(),
})

export const assignSchema = z.object({
  userId: uuid('Choose a member'),
  dueBackAt: optionalDate,
  condition: condition.optional(),
  note: optionalText(500),
})

export const returnSchema = z.object({
  condition,
  locationId: uuid('Invalid location').nullish(),
  note: optionalText(500),
})

export const assetStatusSchema = z.object({
  status: z.enum(['available', 'in_repair', 'retired', 'lost']),
  condition: condition.optional(),
  note: optionalText(500),
})

export const assetNoteSchema = z.object({ note: z.string().trim().min(1, 'Write a note').max(1000) })
