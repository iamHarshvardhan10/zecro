import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { orgToday } from './hr.service.js'
import { createDraft, get as getInvoice } from './invoice.service.js'
import { notify, notifyPermission } from './notification.service.js'

// Finance records: expenses & claims, vendor bills, budgets (reports are in financeReports.service.js).
//
// Who can do what:
//   every member      submits their own expense claims (with receipts), tags them to a client /
//                     project, edits or withdraws them while pending, and sees their own
//   finance.view      sees all expenses, bills, budgets and the reports
//   finance.manage    records company expenses and vendor bills, approves / rejects / reimburses
//                     claims, records bill payments, sets budgets, bills costs to clients

const VIEW = 'finance.view'
const MANAGE = 'finance.manage'
export const MAX_FILE_BYTES = 10 * 1024 * 1024

export const FINANCE_CATEGORIES = [
  ['travel', 'Travel & conveyance'],
  ['meals', 'Meals & entertainment'],
  ['software', 'Software & subscriptions'],
  ['hardware', 'Hardware & equipment'],
  ['subcontractor', 'Freelancers & subcontractors'],
  ['advertising', 'Advertising & marketing'],
  ['office', 'Office supplies'],
  ['rent', 'Rent'],
  ['utilities', 'Electricity, internet & phone'],
  ['professional', 'Legal & professional fees'],
  ['printing', 'Printing & stationery'],
  ['courier', 'Courier & shipping'],
  ['training', 'Training & events'],
  ['bank', 'Bank charges'],
  ['materials', 'Materials & stock'],
  ['other', 'Other'],
].map(([key, label]) => ({ key, label }))
const CATEGORY_KEYS = new Set(FINANCE_CATEGORIES.map((c) => c.key))

const num = (d) => (d == null ? 0 : Number(d))
const round2 = (n) => Math.round(n * 100) / 100
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null)
const person = (u) => (u ? { id: u.id, name: u.name } : null)
const can = (req, p) => req.permissions.has(p)

const checkCategory = (category) => {
  if (!CATEGORY_KEYS.has(category)) throw new ApiError(400, 'Choose a category')
}

/** Client and project must exist; a project's client wins over a separately chosen one. */
const resolveLinks = async (req, { clientId, projectId }) => {
  let client = clientId ?? null
  if (projectId) {
    const project = await prisma.project.findFirst({ where: { id: projectId, organizationId: req.orgId }, select: { clientId: true } })
    if (!project) throw new ApiError(400, 'That project no longer exists')
    client = project.clientId ?? client
  }
  if (client && !(await prisma.client.findFirst({ where: { id: client, organizationId: req.orgId }, select: { id: true } }))) {
    throw new ApiError(400, 'That client no longer exists')
  }
  return { clientId: client, projectId: projectId ?? null }
}

// ---------- Options ----------

export const options = async (req) => {
  const seeAllProjects = can(req, VIEW) || can(req, 'projects.view')
  const [clients, projects, suppliers, purchaseOrders, members] = await Promise.all([
    prisma.client.findMany({ where: { organizationId: req.orgId, status: { not: 'churned' } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.project.findMany({
      where: {
        organizationId: req.orgId,
        status: { not: 'completed' },
        ...(seeAllProjects ? {} : { OR: [{ leadId: req.user.id }, { team: { some: { id: req.user.id } } }] }),
      },
      select: { id: true, name: true, clientId: true, client: { select: { name: true } } },
      orderBy: { name: 'asc' },
    }),
    can(req, MANAGE) ? prisma.inventorySupplier.findMany({ where: { organizationId: req.orgId, archived: false }, select: { id: true, name: true, gstin: true, paymentTerms: true }, orderBy: { name: 'asc' } }) : [],
    can(req, MANAGE)
      ? prisma.purchaseOrder.findMany({
          where: { organizationId: req.orgId, status: { not: 'cancelled' } },
          select: { id: true, number: true, supplierId: true, total: true, subtotal: true, taxTotal: true, orderDate: true },
          orderBy: { orderDate: 'desc' },
          take: 100,
        })
      : [],
    can(req, VIEW) ? prisma.user.findMany({ where: { organizationId: req.orgId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }) : [],
  ])
  return {
    categories: FINANCE_CATEGORIES,
    clients,
    projects: projects.map((p) => ({ id: p.id, name: p.name, clientId: p.clientId, clientName: p.client?.name ?? null })),
    suppliers,
    purchaseOrders: purchaseOrders.map((p) => ({ ...p, total: num(p.total), subtotal: num(p.subtotal), taxTotal: num(p.taxTotal), orderDate: isoDate(p.orderDate) })),
    members,
    canView: can(req, VIEW),
    canManage: can(req, MANAGE),
  }
}

// ---------- Expenses & claims ----------

const expenseInclude = {
  client: { select: { id: true, name: true } },
  project: { select: { id: true, name: true } },
  submittedBy: { select: { id: true, name: true } },
  reviewedBy: { select: { id: true, name: true } },
  invoice: { select: { id: true, number: true, status: true } },
  receipts: { select: { id: true, name: true, contentType: true, size: true } },
}

const expenseOut = (req, e) => ({
  id: e.id,
  kind: e.kind,
  date: isoDate(e.date),
  description: e.description,
  vendor: e.vendor,
  category: e.category,
  amount: num(e.amount),
  gstAmount: num(e.gstAmount),
  total: num(e.total),
  paymentMode: e.paymentMode,
  reference: e.reference,
  client: e.client,
  project: e.project,
  billable: e.billable,
  invoice: e.invoice,
  status: e.status,
  submittedBy: person(e.submittedBy),
  reviewedBy: person(e.reviewedBy),
  reviewedAt: e.reviewedAt,
  reviewNote: e.reviewNote,
  reimbursedAt: e.reimbursedAt,
  notes: e.notes,
  receipts: e.receipts,
  createdAt: e.createdAt,
  canEdit: !e.invoiceId && (can(req, MANAGE) || (e.submittedById === req.user.id && e.status === 'pending')),
})

export const listExpenses = async (req, q, take = 500) => {
  const mine = !can(req, VIEW) || q.mine
  const rows = await prisma.expense.findMany({
    where: {
      organizationId: req.orgId,
      ...(mine ? { submittedById: req.user.id } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.clientId ? { clientId: q.clientId } : {}),
      ...(q.projectId ? { projectId: q.projectId } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.from || q.to ? { date: { ...(q.from ? { gte: toDbDate(q.from) } : {}), ...(q.to ? { lte: toDbDate(q.to) } : {}) } } : {}),
      ...(q.q ? { OR: [{ description: { contains: q.q, mode: 'insensitive' } }, { vendor: { contains: q.q, mode: 'insensitive' } }] } : {}),
    },
    include: expenseInclude,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take,
  })
  return rows.map((e) => expenseOut(req, e))
}

const findExpense = async (req, id) => {
  const e = await prisma.expense.findFirst({ where: { id, organizationId: req.orgId }, include: expenseInclude })
  if (!e || (!can(req, VIEW) && e.submittedById !== req.user.id)) throw new ApiError(404, 'Expense not found')
  return e
}

const expenseData = async (req, input) => {
  checkCategory(input.category)
  const links = await resolveLinks(req, input)
  const amount = round2(input.amount)
  const gstAmount = round2(input.gstAmount ?? 0)
  return {
    date: toDbDate(input.date),
    description: input.description,
    vendor: input.vendor ?? null,
    category: input.category,
    amount,
    gstAmount,
    total: round2(amount + gstAmount),
    paymentMode: input.paymentMode ?? null,
    reference: input.reference ?? null,
    ...links,
    billable: !!input.billable && !!links.clientId,
    notes: input.notes ?? null,
  }
}

export const createExpense = async (req, input) => {
  // Finance records company expenses; anyone can claim back what they paid.
  const kind = input.kind === 'company' && can(req, MANAGE) ? 'company' : 'claim'
  const e = await prisma.expense.create({
    data: {
      ...(await expenseData(req, input)),
      organizationId: req.orgId,
      kind,
      status: kind === 'company' ? 'approved' : 'pending',
      submittedById: req.user.id,
      ...(kind === 'company' ? { reviewedById: req.user.id, reviewedAt: new Date() } : {}),
    },
    include: expenseInclude,
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: kind === 'claim' ? 'claimed an expense:' : 'recorded an expense:', target: `${e.description} (₹${num(e.total)})` })
  if (kind === 'claim') {
    notifyPermission(req.orgId, MANAGE, {
      kind: 'approval',
      title: `${req.user.name} claimed an expense`,
      body: `${e.description} · ₹${num(e.total)}`,
      href: '/dashboard/finance',
      except: req.user.id,
    })
  }
  return expenseOut(req, e)
}

export const updateExpense = async (req, id, input) => {
  const e = await findExpense(req, id)
  if (!expenseOut(req, e).canEdit) {
    throw new ApiError(403, e.invoiceId ? 'This expense was billed to the client. Remove it from the invoice first.' : 'Only pending claims can be changed')
  }
  const updated = await prisma.expense.update({ where: { id }, data: await expenseData(req, { ...expenseOut(req, e), clientId: e.clientId, projectId: e.projectId, ...input }), include: expenseInclude })
  return expenseOut(req, updated)
}

export const deleteExpense = async (req, id) => {
  const e = await findExpense(req, id)
  if (!expenseOut(req, e).canEdit) throw new ApiError(403, 'This expense can’t be deleted')
  await prisma.expense.delete({ where: { id } })
}

const notifyClaimant = (req, e, outcome, note) =>
  notify(req.orgId, [e.submittedById], {
    kind: 'approval',
    title: `Your expense claim was ${outcome}`,
    body: [e.description, `₹${num(e.total)}`, note].filter(Boolean).join(' · '),
    href: '/dashboard/finance',
    except: req.user.id,
  })

export const reviewExpense = async (req, id, { decision, note }) => {
  const e = await findExpense(req, id)
  if (e.status !== 'pending') throw new ApiError(409, `This claim is already ${e.status}`)
  if (e.submittedById === req.user.id && !req.user.role?.isSystem) throw new ApiError(403, 'Someone else has to approve your own claim')
  const updated = await prisma.expense.update({
    where: { id },
    data: { status: decision, reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: note ?? null },
    include: expenseInclude,
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `${decision} the claim of ${e.submittedBy?.name ?? 'a member'}:`, target: e.description })
  notifyClaimant(req, e, decision, note)
  return expenseOut(req, updated)
}

export const reimburseExpense = async (req, id, { paymentMode, reference }) => {
  const e = await findExpense(req, id)
  if (e.kind !== 'claim' || e.status !== 'approved') throw new ApiError(409, 'Only approved claims can be marked reimbursed')
  const updated = await prisma.expense.update({
    where: { id },
    data: { status: 'reimbursed', reimbursedAt: new Date(), paymentMode: paymentMode ?? e.paymentMode, reference: reference ?? e.reference },
    include: expenseInclude,
  })
  notifyClaimant(req, e, 'reimbursed')
  return expenseOut(req, updated)
}

// ---------- Files (receipts, bill copies) ----------

const FILE_TYPES = /^(image\/(png|jpe?g|webp|heic)|application\/pdf)$/i
const checkFile = (contentType, buffer) => {
  if (!buffer?.length) throw new ApiError(400, 'The file is empty')
  if (buffer.length > MAX_FILE_BYTES) throw new ApiError(400, 'Files can be at most 10 MB')
  if (!FILE_TYPES.test(contentType ?? '')) throw new ApiError(400, 'Upload a photo (JPG, PNG, WEBP, HEIC) or a PDF')
}

export const addReceipt = async (req, id, { name }, contentType, buffer) => {
  const e = await findExpense(req, id)
  if (!can(req, MANAGE) && e.submittedById !== req.user.id) throw new ApiError(403, 'Only the person who claimed it can add receipts')
  checkFile(contentType, buffer)
  if ((await prisma.expenseReceipt.count({ where: { expenseId: id } })) >= 10) throw new ApiError(400, 'At most 10 receipts per expense')
  return prisma.expenseReceipt.create({
    data: { expenseId: id, name, contentType: contentType.toLowerCase(), size: buffer.length, data: buffer },
    select: { id: true, name: true, contentType: true, size: true },
  })
}

export const getReceipt = async (req, receiptId) => {
  const r = await prisma.expenseReceipt.findUnique({ where: { id: receiptId }, include: { expense: { select: { id: true } } } })
  if (!r) throw new ApiError(404, 'Receipt not found')
  await findExpense(req, r.expense.id)
  return { name: r.name, contentType: r.contentType, content: Buffer.from(r.data) }
}

export const deleteReceipt = async (req, receiptId) => {
  const r = await prisma.expenseReceipt.findUnique({ where: { id: receiptId } })
  if (!r) throw new ApiError(404, 'Receipt not found')
  const e = await findExpense(req, r.expenseId)
  if (!expenseOut(req, e).canEdit) throw new ApiError(403, 'This expense can’t be changed')
  await prisma.expenseReceipt.delete({ where: { id: receiptId } })
}

// ---------- Vendor bills ----------

const billInclude = {
  supplier: { select: { id: true, name: true } },
  client: { select: { id: true, name: true } },
  project: { select: { id: true, name: true } },
  invoice: { select: { id: true, number: true, status: true } },
  purchaseOrder: { select: { id: true, number: true } },
  createdBy: { select: { id: true, name: true } },
  payments: { include: { recordedBy: { select: { id: true, name: true } } }, orderBy: { date: 'asc' } },
  files: { select: { id: true, name: true, contentType: true, size: true } },
}

const billBalance = (b) => Math.max(0, round2(num(b.total) - num(b.amountPaid) - num(b.tdsAmount)))

const billOut = (b, today) => ({
  id: b.id,
  supplier: b.supplier,
  vendorName: b.vendorName,
  billNumber: b.billNumber,
  billDate: isoDate(b.billDate),
  dueDate: isoDate(b.dueDate),
  description: b.description,
  category: b.category,
  subtotal: num(b.subtotal),
  gstAmount: num(b.gstAmount),
  total: num(b.total),
  amountPaid: num(b.amountPaid),
  tdsAmount: num(b.tdsAmount),
  balance: billBalance(b),
  status: b.status,
  overdue: ['open', 'partially_paid'].includes(b.status) && !!b.dueDate && isoDate(b.dueDate) < today,
  client: b.client,
  project: b.project,
  billable: b.billable,
  invoice: b.invoice,
  purchaseOrder: b.purchaseOrder,
  notes: b.notes,
  createdBy: person(b.createdBy),
  createdAt: b.createdAt,
  payments: b.payments.map((p) => ({ id: p.id, date: isoDate(p.date), amount: num(p.amount), tds: num(p.tds), mode: p.mode, reference: p.reference, note: p.note, recordedBy: person(p.recordedBy) })),
  files: b.files,
})

export const listBills = async (req, q, take = 500) => {
  const rows = await prisma.vendorBill.findMany({
    where: {
      organizationId: req.orgId,
      ...(q.status === 'unpaid' ? { status: { in: ['open', 'partially_paid'] } } : q.status ? { status: q.status } : {}),
      ...(q.clientId ? { clientId: q.clientId } : {}),
      ...(q.projectId ? { projectId: q.projectId } : {}),
      ...(q.supplierId ? { supplierId: q.supplierId } : {}),
      ...(q.from || q.to ? { billDate: { ...(q.from ? { gte: toDbDate(q.from) } : {}), ...(q.to ? { lte: toDbDate(q.to) } : {}) } } : {}),
      ...(q.q ? { OR: [{ vendorName: { contains: q.q, mode: 'insensitive' } }, { description: { contains: q.q, mode: 'insensitive' } }, { billNumber: { contains: q.q, mode: 'insensitive' } }] } : {}),
    },
    include: billInclude,
    orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
    take,
  })
  const today = await orgToday(req.orgId)
  return rows.map((b) => billOut(b, today))
}

const findBill = async (req, id) => {
  const b = await prisma.vendorBill.findFirst({ where: { id, organizationId: req.orgId }, include: billInclude })
  if (!b) throw new ApiError(404, 'Bill not found')
  return b
}

export const getBill = async (req, id) => billOut(await findBill(req, id), await orgToday(req.orgId))

const billData = async (req, input) => {
  checkCategory(input.category)
  const links = await resolveLinks(req, input)
  let vendorName = input.vendorName?.trim()
  let supplierId = input.supplierId ?? null
  if (supplierId) {
    const s = await prisma.inventorySupplier.findFirst({ where: { id: supplierId, organizationId: req.orgId }, select: { name: true } })
    if (!s) throw new ApiError(400, 'That supplier no longer exists')
    vendorName = s.name
  } else if (vendorName && input.saveSupplier) {
    // Remember a new vendor in the supplier list (shared with Inventory).
    const s = await prisma.inventorySupplier.upsert({
      where: { organizationId_name: { organizationId: req.orgId, name: vendorName } },
      create: { organizationId: req.orgId, name: vendorName },
      update: {},
    })
    supplierId = s.id
  }
  if (!vendorName) throw new ApiError(400, 'Who is the bill from?')
  if (input.purchaseOrderId && !(await prisma.purchaseOrder.findFirst({ where: { id: input.purchaseOrderId, organizationId: req.orgId }, select: { id: true } }))) {
    throw new ApiError(400, 'That purchase order no longer exists')
  }
  const subtotal = round2(input.subtotal)
  const gstAmount = round2(input.gstAmount ?? 0)
  return {
    supplierId,
    vendorName,
    billNumber: input.billNumber ?? null,
    billDate: toDbDate(input.billDate),
    dueDate: toDbDate(input.dueDate),
    description: input.description,
    category: input.category,
    subtotal,
    gstAmount,
    total: round2(subtotal + gstAmount),
    ...links,
    billable: !!input.billable && !!links.clientId,
    purchaseOrderId: input.purchaseOrderId ?? null,
    notes: input.notes ?? null,
  }
}

const statusFor = (b) => (b.status === 'cancelled' ? 'cancelled' : billBalance(b) <= 0.005 ? 'paid' : num(b.amountPaid) + num(b.tdsAmount) > 0 ? 'partially_paid' : 'open')

export const createBill = async (req, input) => {
  const data = await billData(req, input)
  const b = await prisma.vendorBill.create({ data: { ...data, organizationId: req.orgId, createdById: req.user.id }, include: billInclude })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'recorded a bill from', target: `${b.vendorName} (₹${num(b.total)})` })
  return billOut(b, await orgToday(req.orgId))
}

export const updateBill = async (req, id, input) => {
  const b = await findBill(req, id)
  if (b.status === 'cancelled') throw new ApiError(409, 'This bill was cancelled')
  if (b.invoiceId) throw new ApiError(409, 'This bill was billed to the client. Remove it from the invoice first.')
  const data = await billData(req, {
    ...billOut(b, await orgToday(req.orgId)),
    supplierId: b.supplierId,
    clientId: b.clientId,
    projectId: b.projectId,
    purchaseOrderId: b.purchaseOrderId,
    ...input,
  })
  if (data.total < num(b.amountPaid) + num(b.tdsAmount) - 0.005) throw new ApiError(400, 'The total can’t be less than what was already paid')
  const updated = await prisma.vendorBill.update({ where: { id }, data: { ...data, status: statusFor({ ...b, ...data }) }, include: billInclude })
  return billOut(updated, await orgToday(req.orgId))
}

export const cancelBill = async (req, id) => {
  const b = await findBill(req, id)
  if (b.payments.length) throw new ApiError(409, 'Remove the payments on this bill before cancelling it')
  const updated = await prisma.vendorBill.update({ where: { id }, data: { status: 'cancelled' }, include: billInclude })
  return billOut(updated, await orgToday(req.orgId))
}

export const deleteBill = async (req, id) => {
  const b = await findBill(req, id)
  if (b.payments.length) throw new ApiError(409, 'Remove the payments on this bill before deleting it')
  if (b.invoiceId) throw new ApiError(409, 'This bill was billed to the client. Remove it from the invoice first.')
  await prisma.vendorBill.delete({ where: { id } })
}

const refreshBill = async (tx, id) => {
  const [sum, bill] = await Promise.all([tx.vendorBillPayment.aggregate({ where: { billId: id }, _sum: { amount: true, tds: true } }), tx.vendorBill.findUnique({ where: { id } })])
  const next = { ...bill, amountPaid: num(sum._sum.amount), tdsAmount: num(sum._sum.tds) }
  await tx.vendorBill.update({ where: { id }, data: { amountPaid: next.amountPaid, tdsAmount: next.tdsAmount, status: statusFor(next) } })
}

export const addBillPayment = async (req, id, data) => {
  const b = await findBill(req, id)
  if (b.status === 'cancelled') throw new ApiError(409, 'This bill was cancelled')
  const due = billBalance(b)
  if (data.amount + (data.tds ?? 0) > due + 0.5) throw new ApiError(400, `Only ₹${due} is due on this bill`)
  await prisma.$transaction(async (tx) => {
    await tx.vendorBillPayment.create({
      data: { billId: id, date: toDbDate(data.date), amount: data.amount, tds: data.tds ?? 0, mode: data.mode, reference: data.reference ?? null, note: data.note ?? null, recordedById: req.user.id },
    })
    await refreshBill(tx, id)
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'paid the bill from', target: `${b.vendorName} (₹${data.amount})` })
  return getBill(req, id)
}

export const deleteBillPayment = async (req, paymentId) => {
  const p = await prisma.vendorBillPayment.findUnique({ where: { id: paymentId }, include: { bill: true } })
  if (!p || p.bill.organizationId !== req.orgId) throw new ApiError(404, 'Payment not found')
  await prisma.$transaction(async (tx) => {
    await tx.vendorBillPayment.delete({ where: { id: paymentId } })
    await refreshBill(tx, p.billId)
  })
  return getBill(req, p.billId)
}

export const addBillFile = async (req, id, { name }, contentType, buffer) => {
  await findBill(req, id)
  checkFile(contentType, buffer)
  if ((await prisma.vendorBillFile.count({ where: { billId: id } })) >= 10) throw new ApiError(400, 'At most 10 files per bill')
  return prisma.vendorBillFile.create({ data: { billId: id, name, contentType: contentType.toLowerCase(), size: buffer.length, data: buffer }, select: { id: true, name: true, contentType: true, size: true } })
}

export const getBillFile = async (req, fileId) => {
  const f = await prisma.vendorBillFile.findUnique({ where: { id: fileId }, include: { bill: { select: { organizationId: true } } } })
  if (!f || f.bill.organizationId !== req.orgId) throw new ApiError(404, 'File not found')
  return { name: f.name, contentType: f.contentType, content: Buffer.from(f.data) }
}

export const deleteBillFile = async (req, fileId) => {
  const f = await prisma.vendorBillFile.findUnique({ where: { id: fileId }, include: { bill: { select: { organizationId: true } } } })
  if (!f || f.bill.organizationId !== req.orgId) throw new ApiError(404, 'File not found')
  await prisma.vendorBillFile.delete({ where: { id: fileId } })
}

// ---------- Budgets ----------

export const listBudgets = async (req) => {
  const rows = await prisma.budget.findMany({ where: { organizationId: req.orgId } })
  return FINANCE_CATEGORIES.map((c) => ({ ...c, monthlyLimit: num(rows.find((r) => r.category === c.key)?.monthlyLimit) || null }))
}

export const setBudgets = async (req, { budgets }) => {
  for (const b of budgets) {
    checkCategory(b.category)
    if (!b.monthlyLimit) await prisma.budget.deleteMany({ where: { organizationId: req.orgId, category: b.category } })
    else {
      await prisma.budget.upsert({
        where: { organizationId_category: { organizationId: req.orgId, category: b.category } },
        create: { organizationId: req.orgId, category: b.category, monthlyLimit: b.monthlyLimit },
        update: { monthlyLimit: b.monthlyLimit },
      })
    }
  }
  return listBudgets(req)
}

export const setProjectBudget = async (req, projectId, { budget }) => {
  const p = await prisma.project.findFirst({ where: { id: projectId, organizationId: req.orgId }, select: { id: true, name: true } })
  if (!p) throw new ApiError(404, 'Project not found')
  await prisma.project.update({ where: { id: projectId }, data: { budget } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `set the cost budget to ₹${budget} for`, target: p.name })
  return { budget }
}

// ---------- Billing costs to the client ----------

/**
 * Puts billable expenses and bills on a new draft invoice for their client (optionally with a
 * markup), and marks them billed. Deleting the draft frees them again.
 */
export const billToClient = async (req, { expenseIds = [], billIds = [], markupPct = 0, gstRate = 18 }) => {
  const [expenses, bills] = await Promise.all([
    prisma.expense.findMany({ where: { id: { in: expenseIds }, organizationId: req.orgId, billable: true, invoiceId: null, status: { in: ['approved', 'reimbursed'] } } }),
    prisma.vendorBill.findMany({ where: { id: { in: billIds }, organizationId: req.orgId, billable: true, invoiceId: null, status: { not: 'cancelled' } } }),
  ])
  if (expenses.length !== expenseIds.length || bills.length !== billIds.length) throw new ApiError(409, 'Some of those costs were already billed or aren’t billable any more')
  const all = [...expenses, ...bills]
  if (!all.length) throw new ApiError(400, 'Choose what to bill')
  const clientIds = new Set(all.map((x) => x.clientId))
  const projectIds = new Set(all.map((x) => x.projectId ?? 'none'))
  if (clientIds.size !== 1 || clientIds.has(null)) throw new ApiError(400, 'Bill one client’s costs at a time')
  const factor = 1 + markupPct / 100
  const items = [
    ...expenses.map((e) => ({ description: e.description.slice(0, 200), details: `${isoDate(e.date)}${e.vendor ? ` · ${e.vendor}` : ''}`, hsn: null, quantity: 1, unit: null, rate: round2(num(e.amount) * factor), discountPct: 0, gstRate })),
    ...bills.map((b) => ({ description: `${b.description}`.slice(0, 200), details: `${b.vendorName}${b.billNumber ? ` · bill ${b.billNumber}` : ''} · ${isoDate(b.billDate)}`, hsn: null, quantity: 1, unit: null, rate: round2(num(b.subtotal) * factor), discountPct: 0, gstRate })),
  ]
  const invoice = await prisma.$transaction(async (tx) => {
    const inv = await createDraft(
      req.orgId,
      req.user.id,
      { clientId: [...clientIds][0], projectId: projectIds.size === 1 && !projectIds.has('none') ? [...projectIds][0] : null, title: 'Reimbursable costs', items },
      tx,
    )
    if (expenses.length) await tx.expense.updateMany({ where: { id: { in: expenses.map((e) => e.id) } }, data: { invoiceId: inv.id } })
    if (bills.length) await tx.vendorBill.updateMany({ where: { id: { in: bills.map((b) => b.id) } }, data: { invoiceId: inv.id } })
    return inv
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'billed costs to the client on a draft invoice', target: `${all.length} item(s)` })
  return getInvoice(req, invoice.id)
}

// ---------- CSV ----------

const CSV_ROWS = 50000 // lists on the page stop at 500; a downloaded file must not

export const csv = (rows) =>
  rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === null || v === undefined ? '' : String(v)
          // Keep spreadsheet apps from running a cell as a formula.
          const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
          return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
        })
        .join(','),
    )
    .join('\r\n')

const categoryLabel = (k) => FINANCE_CATEGORIES.find((c) => c.key === k)?.label ?? k

export const expensesCsv = async (req, q) => {
  const rows = await listExpenses(req, q, CSV_ROWS)
  return csv([
    ['Date', 'Type', 'Description', 'Vendor', 'Category', 'Client', 'Project', 'Amount', 'GST', 'Total', 'Status', 'Billable', 'Invoice', 'Submitted by', 'Payment mode', 'Reference'],
    ...rows.map((e) => [e.date, e.kind, e.description, e.vendor, categoryLabel(e.category), e.client?.name, e.project?.name, e.amount, e.gstAmount, e.total, e.status, e.billable ? 'yes' : 'no', e.invoice?.number, e.submittedBy?.name, e.paymentMode, e.reference]),
  ])
}

export const billsCsv = async (req, q) => {
  const rows = await listBills(req, q, CSV_ROWS)
  return csv([
    ['Bill date', 'Due date', 'Vendor', 'Bill no.', 'Description', 'Category', 'Client', 'Project', 'Subtotal', 'GST', 'Total', 'Paid', 'TDS', 'Balance', 'Status'],
    ...rows.map((b) => [b.billDate, b.dueDate, b.vendorName, b.billNumber, b.description, categoryLabel(b.category), b.client?.name, b.project?.name, b.subtotal, b.gstAmount, b.total, b.amountPaid, b.tdsAmount, b.balance, b.status]),
  ])
}

export const ledgerCsv = (ledger) =>
  csv([
    ['Client', 'Project', 'Invoiced (incl. GST)', 'Revenue (excl. GST)', 'Received', 'Outstanding', 'Expenses', 'Vendor bills', 'Salaries', 'Total cost', 'Profit', 'Margin %', 'Budget', 'Budget used %'],
    ...ledger.clients.flatMap((c) => [
      ...c.projects.map((p) => [c.client.name, p.project.name, p.totals.invoiced, p.totals.revenue, p.totals.received, p.totals.outstanding, p.totals.expenses, p.totals.bills, p.totals.salaries, p.totals.costs, p.totals.profit, p.totals.margin, p.budget.amount || '', p.budget.used ?? '']),
      ...(c.other.revenue || c.other.costs || c.other.received ? [[c.client.name, '(not linked to a project)', c.other.invoiced, c.other.revenue, c.other.received, c.other.outstanding, c.other.expenses, c.other.bills, c.other.salaries, c.other.costs, c.other.profit, c.other.margin, '', '']] : []),
      [`${c.client.name} total`, '', c.totals.invoiced, c.totals.revenue, c.totals.received, c.totals.outstanding, c.totals.expenses, c.totals.bills, c.totals.salaries, c.totals.costs, c.totals.profit, c.totals.margin, '', ''],
    ]),
    ...ledger.internalProjects.map((p) => ['(internal)', p.project.name, p.totals.invoiced, p.totals.revenue, p.totals.received, p.totals.outstanding, p.totals.expenses, p.totals.bills, p.totals.salaries, p.totals.costs, p.totals.profit, p.totals.margin, p.budget.amount || '', p.budget.used ?? '']),
    ['Overhead (no client or project)', '', '', '', '', '', ledger.overhead.expenses, ledger.overhead.bills, ledger.overhead.salaries, ledger.overhead.costs, '', '', '', ''],
    ['TOTAL', '', ledger.totals.invoiced, ledger.totals.revenue, ledger.totals.received, ledger.totals.outstanding, ledger.totals.expenses, ledger.totals.bills, ledger.totals.salaries, ledger.totals.costs, ledger.totals.profit, ledger.totals.margin, '', ''],
  ])
