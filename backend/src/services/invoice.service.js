import { randomBytes } from 'node:crypto'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { invoiceEmail } from '../mail/templates/invoice.js'
import ApiError from '../utils/ApiError.js'
import { DEFAULT_PAGE, fillFields } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import { inr, postAppUpdate } from './connectApp.js'
import { recordActivity } from './crm.service.js'
import { renderFile } from './document.service.js'
import { orgToday } from './hr.service.js'
import {
  OUTSIDE_INDIA,
  balanceOf,
  canonicalState,
  financialYear,
  isIntraState,
  priceInvoice,
  round2,
  stateFromGstin,
  statusFor,
} from './invoiceCalc.js'
import { amountInWords, money } from './payrollCalc.js'

// Invoices (see the Invoice model).
//
//   draft ──issue (send / mark sent)──▶ sent ──payments──▶ partially_paid ──▶ paid
//                                        └──credit note for the full amount──▶ cancelled
//   overdue = issued, money still due, past the due date (worked out, not stored).
//
// Who can do what: invoices.view sees invoices, payments, statements; invoices.manage creates,
// issues, sends, records payments and credit notes, and manages recurring invoices and settings.
// The client sees an issued invoice at /i/<token> (view and PDF only).

const num = (d) => (d == null ? 0 : Number(d))
export const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
export const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : iso)
/** Whole days from one ISO date to another. */
export const daysBetween = (from, to) => Math.round((toDbDate(to) - toDbDate(from)) / 86400000)
export const addDays = (iso, n) => isoDate(new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86400000))
export const longDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const lines = (s) => esc(s).replace(/\r?\n/g, '<br />')
export const invoiceLink = (token) => `${env.CLIENT_URL}/i/${token}`
const ISSUED = ['sent', 'partially_paid', 'paid']

// ---------- Settings ----------

const DEFAULTS = {
  legalName: null, gstin: null, pan: null, state: null, address: null, email: null, phone: null,
  bankName: null, accountName: null, accountNumber: null, ifsc: null, branch: null, upiId: null,
  prefix: 'INV/', nextNumber: 1, numberFy: null, cnPrefix: 'CN/', cnNextNumber: 1, cnNumberFy: null,
  dueDays: 15, terms: null, notes: null, templateId: null, emailMessage: null, remindersOn: true, reminderDays: [3, 10, 20],
}
const SETTING_KEYS = Object.keys(DEFAULTS).filter((k) => !['numberFy', 'cnNumberFy'].includes(k))

const settingsOut = (row) => Object.fromEntries(SETTING_KEYS.map((k) => [k, row ? row[k] : DEFAULTS[k]]))
export const loadSettings = async (organizationId) => settingsOut(await prisma.invoiceSettings.findUnique({ where: { organizationId } }))

export const getSettings = async (req) => {
  const [row, today, org] = await Promise.all([
    prisma.invoiceSettings.findUnique({ where: { organizationId: req.orgId } }),
    orgToday(req.orgId),
    prisma.organization.findUnique({ where: { id: req.orgId } }),
  ])
  const s = settingsOut(row)
  const fy = financialYear(today)
  const [nextNumber, cnNextNumber] = await Promise.all(['inv', 'cn'].map((kind) => upcoming(prisma, req.orgId, kind, fy, row)))
  return { ...s, nextNumber, cnNextNumber, financialYear: fy, organization: { name: org.name, address: org.address, phone: org.phone }, ready: !!(s.state && (s.legalName || org.name)) }
}

export const updateSettings = async (req, { nextNumber: invNext, cnNextNumber: cnNext, ...data }) => {
  if (data.templateId && !(await prisma.documentTemplate.findFirst({ where: { id: data.templateId, organizationId: req.orgId } }))) {
    throw new ApiError(400, 'That template no longer exists')
  }
  if (data.gstin && !data.state) data.state = stateFromGstin(data.gstin) ?? undefined
  const fy = financialYear(await orgToday(req.orgId))
  await prisma.$transaction(async (tx) => {
    await lockSettings(tx, req.orgId)
    // Where to carry on from, for a business that already gave out numbers this year somewhere else.
    for (const [kind, next] of [['inv', invNext], ['cn', cnNext]]) {
      if (next === undefined) continue
      const last = await lastGiven(tx, req.orgId, kind, fy)
      if (next <= last) throw new ApiError(400, `${kind === 'cn' ? 'Credit note' : 'Invoice'} number ${last} is already used this year. The next one must be ${last + 1} or more.`)
      Object.assign(data, { [COUNTERS[kind].next]: next, [COUNTERS[kind].fy]: fy })
    }
    await tx.invoiceSettings.update({ where: { organizationId: req.orgId }, data })
  })
  return getSettings(req)
}

const COUNTERS = { inv: { next: 'nextNumber', fy: 'numberFy', prefix: 'prefix' }, cn: { next: 'cnNextNumber', fy: 'cnNumberFy', prefix: 'cnPrefix' } }

/** The settings row (made if missing), locked until the transaction ends so two numbers can't clash. */
const lockSettings = async (tx, organizationId) => {
  await tx.invoiceSettings.upsert({ where: { organizationId }, create: { ...DEFAULTS, organizationId }, update: {} })
  await tx.$queryRaw`SELECT id FROM "InvoiceSettings" WHERE "organizationId" = ${organizationId} FOR UPDATE`
  return tx.invoiceSettings.findUnique({ where: { organizationId } })
}

/** The highest number given in a financial year, 0 if none. */
const lastGiven = async (db, organizationId, kind, fy) => {
  const used = await (kind === 'cn' ? db.creditNote : db.invoice).findMany({ where: { organizationId, number: { contains: `${fy}/` } }, select: { number: true } })
  return used.reduce((max, u) => Math.max(max, Number(new RegExp(`${fy}/(\\d+)$`).exec(u.number)?.[1] ?? 0)), 0)
}

/** The number a financial year is up to. The settings only count the latest year used. */
const upcoming = async (db, organizationId, kind, fy, settings) =>
  settings?.[COUNTERS[kind].fy] === fy ? settings[COUNTERS[kind].next] : (await lastGiven(db, organizationId, kind, fy)) + 1

/**
 * The next number in a financial year (INV/2026-27/0001), inside a transaction.
 *
 * The settings count the latest year used. Any other year (the first invoice of a new one, or one
 * dated back into the last) continues from the numbers already given in it; dating back leaves the
 * count of the latest year alone.
 */
const nextNumber = async (tx, organizationId, kind, dateIso) => {
  const fy = financialYear(dateIso)
  const s = await lockSettings(tx, organizationId)
  const key = COUNTERS[kind]
  const n = await upcoming(tx, organizationId, kind, fy, s)
  if (!s[key.fy] || fy >= s[key.fy]) await tx.invoiceSettings.update({ where: { organizationId }, data: { [key.next]: n + 1, [key.fy]: fy } })
  return `${s[key.prefix]}${fy}/${String(n).padStart(4, '0')}`
}

// ---------- Parties ----------

/** Seller details: the invoice settings, falling back to the organization. */
const sellerOf = async (organizationId) => {
  const [s, org] = await Promise.all([loadSettings(organizationId), prisma.organization.findUnique({ where: { id: organizationId } })])
  return {
    name: org.name,
    legalName: s.legalName || org.name,
    gstin: s.gstin,
    pan: s.pan,
    state: s.state,
    address: s.address || org.address || '',
    email: s.email,
    phone: s.phone || org.phone,
    website: org.website,
    bank: { bankName: s.bankName, accountName: s.accountName || s.legalName || org.name, accountNumber: s.accountNumber, ifsc: s.ifsc, branch: s.branch, upiId: s.upiId },
  }
}

const buyerOf = (client) => {
  const contact = client.contacts?.find((c) => c.isPrimary) ?? client.contacts?.[0]
  return {
    name: client.name,
    legalName: client.legalName || client.name,
    gstin: client.gstin,
    state: canonicalState(client.state) ?? stateFromGstin(client.gstin),
    address: [client.billingAddress, [client.city, client.state].filter(Boolean).join(', '), client.country].filter(Boolean).join('\n'),
    email: client.email || contact?.email || null,
    contactName: contact?.name ?? null,
  }
}

/** Where the client's invoices are emailed: the client's own email, else its main contact's. */
export const billingEmails = (client) => {
  const contact = client.contacts?.find((c) => c.isPrimary) ?? client.contacts?.[0]
  return [...new Set([client.email, contact?.email].filter(Boolean))]
}

// ---------- The document ----------

const right = (html, bold) => `<p style="text-align: right">${bold ? `<strong>${html}</strong>` : html}</p>`
const SHADE = 'background-color: #eef2f7'
const SMALL = (html) => `<span style="color: #64748b; font-size: 9pt">${html}</span>`

/** The invoice_table field: items with HSN, rates and amounts, then the totals. */
const itemsTable = (p) => {
  const disc = p.discountTotal > 0
  const widths = disc ? [5, 35, 12, 10, 12, 8, 18] : [5, 41, 12, 11, 13, 18]
  const head = `<tr><th><p>#</p></th><th><p>Item</p></th><th><p>HSN/SAC</p></th><th>${right('Qty')}</th><th>${right('Rate (₹)')}</th>${disc ? `<th>${right('Disc.')}</th>` : ''}<th>${right('Taxable (₹)')}</th></tr>`
  const rows = p.lines
    .map(
      (l, i) =>
        `<tr><td><p>${i + 1}</p></td><td><p><strong>${esc(l.description)}</strong>${l.details ? `<br />${SMALL(lines(l.details))}` : ''}</p></td><td><p>${esc(l.hsn ?? '')}</p></td><td>${right(`${num(l.quantity)}${l.unit ? ` ${esc(l.unit)}` : ''}`)}</td><td>${right(money(num(l.rate)))}</td>${disc ? `<td>${right(num(l.discountPct) ? `${num(l.discountPct)}%` : '—')}</td>` : ''}<td>${right(money(l.taxable))}</td></tr>`,
    )
    .join('')
  const span = widths.length - 1
  const sum = (label, value, bold = false, style = '') =>
    `<tr><td colspan="${span}"${style ? ` style="${style}"` : ''}>${right(label, bold)}</td><td${style ? ` style="${style}"` : ''}>${right(value, bold)}</td></tr>`
  const taxRows = p.intra
    ? sum('CGST', money(p.cgst)) + sum('SGST', money(p.sgst))
    : sum('IGST', money(p.igst))
  return `<table><colgroup>${widths.map((w) => `<col style="width: ${w}%" />`).join('')}</colgroup><thead>${head}</thead><tbody>${rows}
${disc ? sum('Gross', money(p.subtotal)) + sum('Discount', `− ${money(p.discountTotal)}`) : ''}
${sum('Taxable value', money(p.taxableTotal))}
${taxRows}
${p.roundOff ? sum('Round off', `${p.roundOff > 0 ? '+' : '−'} ${money(Math.abs(p.roundOff))}`) : ''}
${sum('Total', `₹ ${money(p.total)}`, true, SHADE)}
</tbody></table>`
}

/** The tax_summary field: tax by HSN and rate, as GST invoices show it. */
const taxSummary = (p) => {
  const head = p.intra
    ? `<tr><th><p>HSN/SAC</p></th><th>${right('Taxable (₹)')}</th><th>${right('CGST')}</th><th>${right('SGST')}</th><th>${right('Total tax')}</th></tr>`
    : `<tr><th><p>HSN/SAC</p></th><th>${right('Taxable (₹)')}</th><th>${right('IGST')}</th><th>${right('Total tax')}</th></tr>`
  const rows = p.taxSummary
    .map((g) =>
      p.intra
        ? `<tr><td><p>${esc(g.hsn ?? '—')}</p></td><td>${right(money(g.taxable))}</td><td>${right(`${money(g.cgst)} ${SMALL(`@${g.rate / 2}%`)}`)}</td><td>${right(`${money(g.sgst)} ${SMALL(`@${g.rate / 2}%`)}`)}</td><td>${right(money(g.cgst + g.sgst))}</td></tr>`
        : `<tr><td><p>${esc(g.hsn ?? '—')}</p></td><td>${right(money(g.taxable))}</td><td>${right(`${money(g.igst)} ${SMALL(`@${g.rate}%`)}`)}</td><td>${right(money(g.igst))}</td></tr>`,
    )
    .join('')
  return `<table><thead>${head}</thead><tbody>${rows}</tbody></table>`
}

const bankDetails = (b) => {
  const rows = [
    ['Account name', b.accountName],
    ['Bank', [b.bankName, b.branch].filter(Boolean).join(', ')],
    ['Account no.', b.accountNumber],
    ['IFSC', b.ifsc],
    ['UPI', b.upiId],
  ].filter(([, v]) => v)
  if (!rows.length) return ''
  return `<p><strong>Bank details</strong></p><p>${rows.map(([k, v]) => `${SMALL(k)}&nbsp; ${esc(v)}`).join('<br />')}</p>`
}

// Used when the organization hasn't chosen its own invoice template.
const BUILT_IN = {
  page: { ...DEFAULT_PAGE, margins: { top: 15, right: 15, bottom: 18, left: 15 } },
  header: '',
  footer: `<p style="text-align: center"><span style="color: #94a3b8; font-size: 8pt"><span data-field="invoice_number" data-label="Invoice number">[n]</span> · Page <span data-field="page" data-label="Page">1</span> of <span data-field="numpages" data-label="Pages">1</span> · This is a computer-generated invoice.</span></p>`,
  content: `<div style="font-size: 9.5pt; line-height: 1.35"><table style="border: none"><tbody><tr>
<td style="border: none; width: 58%"><h2><span style="color: #1f3a5f"><span data-field="seller_legal_name" data-label="Seller">[s]</span></span></h2>
<p><span data-field="seller_address" data-label="Seller address">[a]</span></p>
<p>GSTIN: <strong><span data-field="seller_gstin" data-label="Seller GSTIN">[g]</span></strong> · State: <span data-field="seller_state" data-label="Seller state">[st]</span></p>
<p><span data-field="seller_contact" data-label="Seller contact">[c]</span></p></td>
<td style="border: none"><h1 style="text-align: right"><span style="color: #1f3a5f">TAX INVOICE</span></h1>
<p style="text-align: right"><strong><span data-field="invoice_number" data-label="Invoice number">[n]</span></strong></p>
<p style="text-align: right">Date: <span data-field="invoice_date" data-label="Invoice date">[d]</span></p>
<p style="text-align: right">Due: <span data-field="due_date" data-label="Due date">[due]</span></p></td>
</tr></tbody></table>
<table><tbody><tr><th><p>Bill to</p></th><th><p>Details</p></th></tr>
<tr><td><p><strong><span data-field="client_legal_name" data-label="Client">[c]</span></strong></p><p><span data-field="client_address" data-label="Client address">[a]</span></p><p>GSTIN: <span data-field="client_gstin" data-label="Client GSTIN">[g]</span></p></td>
<td><p>Place of supply: <strong><span data-field="place_of_supply" data-label="Place of supply">[p]</span></strong></p><p><span data-field="reference_line" data-label="Reference">[r]</span></p></td></tr></tbody></table>
<p><span data-field="invoice_table" data-label="Invoice table">[Invoice table]</span></p>
<p><strong>Amount in words:</strong> Rupees <span data-field="total_words" data-label="Total in words">[w]</span> only</p>
<p><span data-field="tax_summary" data-label="Tax summary">[Tax summary]</span></p>
<table style="border: none"><tbody><tr>
<td style="border: none; width: 58%"><p><span data-field="bank_details" data-label="Bank details">[Bank details]</span></p><p><span data-field="notes" data-label="Notes">[notes]</span></p></td>
<td style="border: none"><p style="text-align: right">For <strong><span data-field="seller_legal_name" data-label="Seller">[s]</span></strong></p><p></p><p></p><p style="text-align: right">Authorised signatory</p></td>
</tr></tbody></table>
<p><span data-field="terms" data-label="Terms">[terms]</span></p></div>`,
}

const templateFor = async (organizationId, settings) => {
  const t = settings.templateId ? await prisma.documentTemplate.findFirst({ where: { id: settings.templateId, organizationId } }) : null
  return t ?? { ...BUILT_IN, id: null, fields: [] }
}

/** The filled document for an invoice (draft: live; issued: from its snapshot of parties). */
const renderDocument = async (organizationId, inv, { seller, buyer, settings }) => {
  const p = priceInvoice(inv.items, isIntraState(seller.state, inv.placeOfSupply))
  const project = inv.projectId ? await prisma.project.findUnique({ where: { id: inv.projectId }, select: { name: true } }) : null
  const proposal = inv.proposalId ? await prisma.proposal.findUnique({ where: { id: inv.proposalId }, select: { number: true } }) : null
  const reference = [inv.title, project && `Project: ${project.name}`, proposal && `Against proposal ${proposal.number}`].filter(Boolean).join(' · ')
  const values = {
    'org.name': seller.name,
    'org.address': seller.address,
    'org.phone': seller.phone ?? '',
    'org.website': seller.website ?? '',
    today: longDate(await orgToday(organizationId)),
    invoice_number: inv.number ?? 'DRAFT',
    invoice_date: longDate(isoDate(inv.issueDate)),
    due_date: longDate(isoDate(inv.dueDate)),
    place_of_supply: inv.placeOfSupply,
    seller_legal_name: seller.legalName,
    seller_address: seller.address,
    seller_gstin: seller.gstin ?? '—',
    seller_pan: seller.pan ?? '',
    seller_state: seller.state ?? '—',
    seller_contact: [seller.phone, seller.email].filter(Boolean).join(' · '),
    client_name: buyer.name,
    client_legal_name: buyer.legalName,
    client_address: buyer.address,
    client_gstin: buyer.gstin || 'Unregistered',
    client_state: buyer.state ?? '',
    reference_line: reference,
    project_name: project?.name ?? '',
    proposal_number: proposal?.number ?? '',
    total_amount: money(p.total),
    total_words: amountInWords(p.total),
    amount_due: money(Math.max(0, balanceOf(inv))),
    notes: inv.notes ?? '',
    terms: inv.terms ?? '',
  }
  const blocks = { invoice_table: itemsTable(p), tax_summary: taxSummary(p), bank_details: bankDetails(seller.bank) }
  const template = await templateFor(organizationId, settings)
  let content = template.content || ''
  if (!content.includes('data-field="invoice_table"')) content += `<p><span data-field="invoice_table" data-label="Invoice table">[t]</span></p>`
  return {
    priced: p,
    doc: {
      title: inv.number ?? 'Draft invoice',
      content: fillFields(content, values, blocks),
      header: fillFields(template.header ?? '', values, blocks),
      footer: fillFields(template.footer ?? '', values, blocks),
      page: template.page ?? DEFAULT_PAGE,
    },
  }
}

// ---------- Reading ----------

const include = {
  client: { include: { contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] } } },
  project: { select: { id: true, name: true } },
  proposal: { select: { id: true, number: true } },
  recurring: { select: { id: true, title: true } },
  createdBy: { select: { id: true, name: true } },
  payments: { include: { recordedBy: { select: { id: true, name: true } } }, orderBy: { date: 'asc' } },
  creditNotes: { include: { createdBy: { select: { id: true, name: true } } }, orderBy: { date: 'asc' } },
}

// today: the organization's date (orgToday).
export const isOverdue = (inv, today) => ['sent', 'partially_paid'].includes(inv.status) && isoDate(inv.dueDate) < today && balanceOf(inv) > 0.005

export const summaryOut = (i, today) => ({
  id: i.id,
  number: i.number,
  title: i.title,
  status: i.status,
  overdue: isOverdue(i, today),
  daysOverdue: isOverdue(i, today) ? daysBetween(isoDate(i.dueDate), today) : 0,
  client: i.client ? { id: i.client.id, name: i.client.name } : null,
  issueDate: isoDate(i.issueDate),
  dueDate: isoDate(i.dueDate),
  total: num(i.total),
  paid: round2(num(i.amountPaid) + num(i.tdsTotal)),
  credited: num(i.creditedTotal),
  balance: Math.max(0, balanceOf(i)),
  sentAt: i.sentAt,
  viewedAt: i.viewedAt,
  reminderCount: i.reminderCount,
  recurring: i.recurring ? { id: i.recurring.id, title: i.recurring.title } : null,
  billingEmails: i.client ? billingEmails(i.client) : [],
  updatedAt: i.updatedAt,
})

const detailOut = async (organizationId, i) => {
  const seller = i.seller ?? (await sellerOf(organizationId))
  const intra = isIntraState(seller.state, i.placeOfSupply)
  return {
    ...summaryOut(i, await orgToday(organizationId)),
    placeOfSupply: i.placeOfSupply,
    intra,
    items: i.items,
    ...priceInvoice(i.items, intra),
    amountPaid: num(i.amountPaid),
    tdsTotal: num(i.tdsTotal),
    notes: i.notes,
    terms: i.terms,
    seller: { name: seller.legalName, gstin: seller.gstin, state: seller.state },
    buyer: i.buyer ?? buyerOf(i.client),
    project: i.project,
    proposal: i.proposal,
    link: invoiceLink(i.token),
    createdBy: i.createdBy,
    createdAt: i.createdAt,
    cancelledAt: i.cancelledAt,
    payments: i.payments.map((p) => ({
      id: p.id,
      date: isoDate(p.date),
      amount: num(p.amount),
      tds: num(p.tds),
      mode: p.mode,
      reference: p.reference,
      note: p.note,
      recordedBy: p.recordedBy,
    })),
    creditNotes: i.creditNotes.map((c) => ({ id: c.id, number: c.number, date: isoDate(c.date), reason: c.reason, total: num(c.total), createdBy: c.createdBy })),
  }
}

export const findInvoice = async (organizationId, id, db = prisma) => {
  const inv = await db.invoice.findFirst({ where: { id, organizationId }, include })
  if (!inv) throw new ApiError(404, 'Invoice not found')
  return inv
}

/**
 * Runs work(tx, invoice) while nothing else can change the invoice, so what it checks (status,
 * balance) still holds when it writes: two people, or a double click, take turns.
 */
const withInvoice = (organizationId, id, work) =>
  prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`
      return work(tx, await findInvoice(organizationId, id, tx))
    },
    { maxWait: 10000, timeout: 20000 },
  )

export const get = async (req, id) => detailOut(req.orgId, await findInvoice(req.orgId, id))

export const list = async (req, q) => {
  const rows = await prisma.invoice.findMany({
    where: { organizationId: req.orgId, ...(q.clientId ? { clientId: q.clientId } : {}) },
    include: { client: { include: { contacts: { select: { email: true, isPrimary: true, createdAt: true } } } }, recurring: { select: { id: true, title: true } } },
    orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
  })
  const today = await orgToday(req.orgId)
  const invoices = rows.map((i) => summaryOut(i, today))
  const fyStart = `${financialYear(today).slice(0, 4)}-04-01`
  const monthStart = `${today.slice(0, 7)}-01`
  const issued = invoices.filter((i) => ISSUED.includes(i.status))
  const payments = await prisma.invoicePayment.aggregate({
    where: { organizationId: req.orgId, date: { gte: toDbDate(monthStart) } },
    _sum: { amount: true, tds: true },
  })
  return {
    invoices,
    stats: {
      outstanding: round2(issued.reduce((s, i) => s + i.balance, 0)),
      overdue: round2(invoices.filter((i) => i.overdue).reduce((s, i) => s + i.balance, 0)),
      overdueCount: invoices.filter((i) => i.overdue).length,
      invoicedThisFy: round2(issued.filter((i) => i.issueDate >= fyStart).reduce((s, i) => s + i.total, 0)),
      receivedThisMonth: round2(num(payments._sum.amount) + num(payments._sum.tds)),
      drafts: invoices.filter((i) => i.status === 'draft').length,
    },
  }
}

// ---------- Drafts ----------

const checkClient = async (organizationId, clientId) => {
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId }, include: { contacts: true } })
  if (!client) throw new ApiError(400, 'That client no longer exists')
  return client
}

const checkLinks = async (organizationId, { projectId, proposalId }) => {
  if (projectId && !(await prisma.project.findFirst({ where: { id: projectId, organizationId } }))) throw new ApiError(400, 'That project no longer exists')
  if (proposalId && !(await prisma.proposal.findFirst({ where: { id: proposalId, organizationId } }))) throw new ApiError(400, 'That proposal no longer exists')
}

const totalsData = (p) => ({
  subtotal: p.subtotal,
  discountTotal: p.discountTotal,
  taxableTotal: p.taxableTotal,
  cgst: p.cgst,
  sgst: p.sgst,
  igst: p.igst,
  roundOff: p.roundOff,
  total: p.total,
})

/** Creates a draft. Used by the form, bulk generation, recurring invoices and proposals. */
export const createDraft = async (organizationId, userId, data, db = prisma) => {
  const client = await checkClient(organizationId, data.clientId)
  await checkLinks(organizationId, data)
  const [settings, seller] = await Promise.all([loadSettings(organizationId), sellerOf(organizationId)])
  const placeOfSupply = data.placeOfSupply ?? buyerOf(client).state ?? seller.state ?? OUTSIDE_INDIA
  const issueDate = data.issueDate ?? (await orgToday(organizationId))
  const p = priceInvoice(data.items, isIntraState(seller.state, placeOfSupply))
  return db.invoice.create({
    data: {
      organizationId,
      clientId: client.id,
      projectId: data.projectId ?? null,
      proposalId: data.proposalId ?? null,
      recurringId: data.recurringId ?? null,
      title: data.title ?? null,
      issueDate: toDbDate(issueDate),
      dueDate: toDbDate(data.dueDate ?? addDays(issueDate, data.dueDays ?? settings.dueDays)),
      placeOfSupply,
      items: data.items,
      ...totalsData(p),
      notes: data.notes !== undefined ? data.notes : settings.notes,
      terms: data.terms !== undefined ? data.terms : settings.terms,
      token: randomBytes(24).toString('base64url'),
      createdById: userId ?? null,
    },
  })
}

export const create = async (req, data) => {
  const inv = await createDraft(req.orgId, req.user.id, data)
  return get(req, inv.id)
}

export const update = async (req, id, data) => {
  const inv = await findInvoice(req.orgId, id)
  if (inv.status !== 'draft') throw new ApiError(409, 'An issued invoice can’t be changed. Make a credit note to correct it.')
  if (data.clientId) await checkClient(req.orgId, data.clientId)
  await checkLinks(req.orgId, data)
  const seller = await sellerOf(req.orgId)
  const next = { ...inv, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) }
  const p = priceInvoice(next.items, isIntraState(seller.state, next.placeOfSupply))
  const { count } = await prisma.invoice.updateMany({
    where: { id, status: 'draft' }, // it may have been issued meanwhile
    data: {
      clientId: next.clientId,
      projectId: next.projectId ?? null,
      proposalId: next.proposalId ?? null,
      title: next.title ?? null,
      issueDate: data.issueDate ? toDbDate(data.issueDate) : inv.issueDate,
      dueDate: data.dueDate ? toDbDate(data.dueDate) : inv.dueDate,
      placeOfSupply: next.placeOfSupply,
      items: next.items,
      ...totalsData(p),
      notes: next.notes ?? null,
      terms: next.terms ?? null,
    },
  })
  if (!count) throw new ApiError(409, 'This invoice was just issued, so it can’t be changed. Make a credit note to correct it.')
  return get(req, id)
}

export const remove = async (req, id) => {
  const inv = await findInvoice(req.orgId, id)
  if (inv.status !== 'draft') throw new ApiError(409, 'Issued invoices are kept for your records. Cancel it with a credit note instead.')
  const { count } = await prisma.invoice.deleteMany({ where: { id, status: 'draft' } })
  if (!count) throw new ApiError(409, 'This invoice was just issued, so it can’t be deleted. Cancel it with a credit note instead.')
}

// ---------- Issuing & sending ----------

/** Gives a draft its number and freezes its details. Returns the issued invoice (unchanged if already issued). */
export const issue = async (organizationId, id) => {
  const [settings, seller] = await Promise.all([loadSettings(organizationId), sellerOf(organizationId)])
  await withInvoice(organizationId, id, async (tx, inv) => {
    if (inv.status === 'cancelled') throw new ApiError(409, 'This invoice was cancelled')
    if (inv.status !== 'draft') return
    if (!inv.items.length) throw new ApiError(400, 'Add at least one item')
    if (!seller.state) throw new ApiError(400, 'Set your state (and GSTIN) in Invoices → Settings before issuing invoices')
    const buyer = buyerOf(inv.client)
    const number = await nextNumber(tx, organizationId, 'inv', isoDate(inv.issueDate))
    const issued = { ...inv, number }
    const { priced, doc } = await renderDocument(organizationId, issued, { seller, buyer, settings })
    await tx.invoice.update({
      where: { id },
      data: { number, status: 'sent', seller, buyer, snapshot: { content: doc.content, header: doc.header, footer: doc.footer, page: doc.page }, ...totalsData(priced) },
    })
  })
  return findInvoice(organizationId, id)
}

/** PDF of an invoice: drafts from the live details, issued invoices from their snapshot. */
export const pdfOf = async (organizationId, inv) => {
  let doc
  if (inv.snapshot) doc = { title: inv.number, ...inv.snapshot }
  else {
    const [settings, seller] = await Promise.all([loadSettings(organizationId), sellerOf(organizationId)])
    doc = (await renderDocument(organizationId, inv, { seller, buyer: buyerOf(inv.client), settings })).doc
  }
  const file = await renderFile(doc, 'pdf')
  return { ...file, filename: `${(inv.number ?? 'draft-invoice').replace(/[/\\]/g, '-')}.pdf` }
}

export const pdf = async (req, id) => pdfOf(req.orgId, await findInvoice(req.orgId, id))

/** Issues (if needed) and emails one invoice to its client: PDF plus a link to view it. */
export const sendOne = async (req, id, { to, cc, message } = {}) => {
  let inv = await findInvoice(req.orgId, id)
  if (inv.status === 'cancelled') throw new ApiError(409, 'This invoice was cancelled')
  const recipients = to?.length ? to : billingEmails(inv.client)
  if (!recipients.length) throw new ApiError(400, `${inv.client.name} has no email address. Add one to the client in the CRM.`)
  inv = await issue(req.orgId, id)
  const [file, settings, seller] = await Promise.all([pdfOf(req.orgId, inv), loadSettings(req.orgId), sellerOf(req.orgId)])
  const greeting = inv.buyer?.contactName ? `Dear ${inv.buyer.contactName.split(' ')[0]},` : 'Hello,'
  const body =
    message ||
    settings.emailMessage ||
    `${greeting}\n\nPlease find attached invoice ${inv.number}${inv.title ? ` for ${inv.title}` : ''}, due on ${longDate(isoDate(inv.dueDate))}.\n\nThank you for your business.\n\nRegards,\n${req.user.name}\n${req.org.name}`
  const email = invoiceEmail({
    organizationName: req.org.name,
    senderName: req.user.name,
    senderEmail: req.user.email,
    number: inv.number,
    title: inv.title,
    total: num(inv.total),
    balance: Math.max(0, balanceOf(inv)),
    dueDate: longDate(isoDate(inv.dueDate)),
    message: body,
    link: invoiceLink(inv.token),
    bank: seller.bank,
    filename: file.filename,
  })
  const delivered = await sendMail({
    to: recipients.join(', '),
    cc,
    subject: `Invoice ${inv.number} from ${req.org.name} · ₹${money(num(inv.total))}`,
    fromName: req.org.name,
    replyTo: req.user.email,
    attachments: [{ filename: file.filename, content: file.content, contentType: file.contentType }],
    ...email,
  })
  if (delivered) {
    await prisma.invoice.update({ where: { id }, data: { sentAt: new Date() } })
    await recordActivity(req.orgId, {
      type: 'email',
      subject: `Invoice ${inv.number} sent`,
      body: `₹${money(num(inv.total))} · due ${longDate(isoDate(inv.dueDate))} · to ${recipients.join(', ')}`,
      clientId: inv.clientId,
      createdById: req.user.id,
    })
  }
  return { delivered, invoice: await get(req, id), to: recipients }
}

export const send = async (req, id, body) => {
  const r = await sendOne(req, id, body)
  if (r.delivered) logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'sent invoice', target: `${r.invoice.number} to ${r.invoice.client.name}` })
  return {
    delivered: r.delivered,
    message: r.delivered
      ? `Sent to ${r.to.join(', ')}`
      : 'The invoice is issued, but the email couldn’t be sent (email isn’t set up on the server). Download the PDF or copy the link and send it yourself.',
    invoice: r.invoice,
  }
}

/** Issues without emailing (handed over in person, sent on WhatsApp). */
export const markSent = async (req, id) => {
  const inv = await findInvoice(req.orgId, id)
  if (inv.status !== 'draft') throw new ApiError(409, 'This invoice is already issued')
  await issue(req.orgId, id)
  await prisma.invoice.update({ where: { id }, data: { sentAt: new Date() } })
  return get(req, id)
}

// ---------- Payments ----------

const refreshTotals = async (tx, id) => {
  const [paid, credited, inv] = await Promise.all([
    tx.invoicePayment.aggregate({ where: { invoiceId: id }, _sum: { amount: true, tds: true } }),
    tx.creditNote.aggregate({ where: { invoiceId: id }, _sum: { total: true } }),
    tx.invoice.findUnique({ where: { id } }),
  ])
  const next = { ...inv, amountPaid: num(paid._sum.amount), tdsTotal: num(paid._sum.tds), creditedTotal: num(credited._sum.total) }
  // Credited in full with nothing paid: the invoice is cancelled.
  const status =
    inv.status === 'cancelled'
      ? 'cancelled'
      : next.creditedTotal >= num(inv.total) - 0.005 && next.amountPaid + next.tdsTotal === 0
        ? 'cancelled'
        : statusFor({ ...next, status: inv.status === 'draft' ? 'draft' : 'sent' })
  await tx.invoice.update({
    where: { id },
    data: {
      amountPaid: next.amountPaid,
      tdsTotal: next.tdsTotal,
      creditedTotal: next.creditedTotal,
      status,
      ...(status === 'cancelled' && !inv.cancelledAt ? { cancelledAt: new Date() } : {}),
    },
  })
}

export const addPayment = async (req, id, data) => {
  const today = await orgToday(req.orgId)
  const inv = await withInvoice(req.orgId, id, async (tx, inv) => {
    if (!ISSUED.includes(inv.status)) throw new ApiError(409, inv.status === 'draft' ? 'Issue the invoice before recording a payment' : 'This invoice was cancelled')
    const due = balanceOf(inv)
    if (data.amount + (data.tds ?? 0) > due + 0.5) throw new ApiError(400, `Only ₹${money(due)} is due on ${inv.number}`)
    await tx.invoicePayment.create({
      data: {
        organizationId: req.orgId,
        invoiceId: id,
        date: toDbDate(data.date ?? today),
        amount: data.amount,
        tds: data.tds ?? 0,
        mode: data.mode,
        reference: data.reference ?? null,
        note: data.note ?? null,
        recordedById: req.user.id,
      },
    })
    await refreshTotals(tx, id)
    return inv
  })
  await recordActivity(req.orgId, {
    type: 'note',
    subject: `Payment received on ${inv.number}`,
    body: `₹${money(data.amount)}${data.tds ? ` + TDS ₹${money(data.tds)}` : ''} · ${data.mode.replace('_', ' ')}${data.reference ? ` · ${data.reference}` : ''}`,
    clientId: inv.clientId,
    createdById: req.user.id,
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'recorded a payment on', target: `${inv.number} (₹${money(data.amount)})` })
  const updated = await get(req, id)
  postAppUpdate(req.orgId, 'invoice_payment', {
    title: updated.status === 'paid' ? 'Invoice paid' : 'Payment received',
    text: `${inr(data.amount + (data.tds ?? 0))} received from ${inv.client.name} on ${inv.number}${updated.status === 'paid' ? ' · paid in full ✅' : ` · ${inr(updated.balance)} still due`}`,
    href: '/dashboard/invoices',
  })
  return updated
}

export const removePayment = async (req, paymentId) => {
  const pay = await prisma.invoicePayment.findFirst({ where: { id: paymentId, organizationId: req.orgId } })
  if (!pay) throw new ApiError(404, 'Payment not found')
  await withInvoice(req.orgId, pay.invoiceId, async (tx) => {
    await tx.invoicePayment.deleteMany({ where: { id: paymentId } })
    await refreshTotals(tx, pay.invoiceId)
  })
  return get(req, pay.invoiceId)
}

// ---------- Credit notes ----------

/**
 * A credit note against an issued invoice. full: the whole invoice (cancels it when nothing was
 * paid); otherwise the given items (a price correction, a returned part of the work).
 */
export const createCreditNote = async (req, id, { reason, full, items, date }) => {
  const cnDate = date ?? (await orgToday(req.orgId))
  const [cn, inv] = await withInvoice(req.orgId, id, async (tx, inv) => {
    if (!ISSUED.includes(inv.status)) throw new ApiError(409, inv.status === 'draft' ? 'A draft can simply be changed or deleted' : 'This invoice was already cancelled')
    const intra = isIntraState(inv.seller?.state, inv.placeOfSupply)
    const p = priceInvoice(full ? inv.items : items, intra)
    // Credit what remains: never more than the invoice total less earlier credits.
    const room = round2(num(inv.total) - num(inv.creditedTotal))
    const total = full ? room : p.total
    if (total <= 0) throw new ApiError(400, 'Nothing left to credit on this invoice')
    if (total > room + 0.5) throw new ApiError(400, `At most ₹${money(room)} can still be credited on ${inv.number}`)
    const scale = full && p.total ? total / p.total : 1
    const number = await nextNumber(tx, req.orgId, 'cn', cnDate)
    const note = await tx.creditNote.create({
      data: {
        organizationId: req.orgId,
        invoiceId: id,
        number,
        date: toDbDate(cnDate),
        reason,
        items: full ? inv.items : items,
        taxableTotal: round2(p.taxableTotal * scale),
        cgst: round2(p.cgst * scale),
        sgst: round2(p.sgst * scale),
        igst: round2(p.igst * scale),
        total,
        createdById: req.user.id,
      },
    })
    await refreshTotals(tx, id)
    return [note, inv]
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `issued credit note ${cn.number} against`, target: inv.number })
  return get(req, id)
}

/** A credit note as a PDF (a simple standard layout). */
export const creditNotePdf = async (req, cnId) => {
  const cn = await prisma.creditNote.findFirst({ where: { id: cnId, organizationId: req.orgId }, include: { invoice: true } })
  if (!cn) throw new ApiError(404, 'Credit note not found')
  const seller = cn.invoice.seller ?? (await sellerOf(req.orgId))
  const buyer = cn.invoice.buyer ?? {}
  const p = priceInvoice(cn.items, isIntraState(seller.state, cn.invoice.placeOfSupply))
  const content = `<h1><span style="color: #1f3a5f">CREDIT NOTE</span></h1>
<p><strong>${esc(cn.number)}</strong> · ${longDate(isoDate(cn.date))} · against invoice <strong>${esc(cn.invoice.number)}</strong> dated ${longDate(isoDate(cn.invoice.issueDate))}</p>
<table><tbody><tr><th><p>From</p></th><th><p>To</p></th></tr><tr>
<td><p><strong>${esc(seller.legalName)}</strong><br />${lines(seller.address)}<br />GSTIN: ${esc(seller.gstin ?? '—')}</p></td>
<td><p><strong>${esc(buyer.legalName ?? '')}</strong><br />${lines(buyer.address ?? '')}<br />GSTIN: ${esc(buyer.gstin || 'Unregistered')}</p></td>
</tr></tbody></table>
<p><strong>Reason:</strong> ${esc(cn.reason)}</p>
${itemsTable({ ...p, total: num(cn.total), roundOff: round2(num(cn.total) - (p.taxableTotal + p.cgst + p.sgst + p.igst)) })}
<p><strong>Amount in words:</strong> Rupees ${esc(amountInWords(num(cn.total)))} only</p>
<p></p><p style="text-align: right">For <strong>${esc(seller.legalName)}</strong></p><p></p><p style="text-align: right">Authorised signatory</p>`
  const file = await renderFile({ title: cn.number, content, header: '', footer: '', page: DEFAULT_PAGE }, 'pdf')
  return { ...file, filename: `${cn.number.replace(/[/\\]/g, '-')}.pdf` }
}

// ---------- From a proposal ----------

/** A draft from an accepted proposal: all of it, or a percentage (e.g. a 50% advance). */
export const fromProposal = async (req, { proposalId, percent }) => {
  const p = await prisma.proposal.findFirst({
    where: { id: proposalId, organizationId: req.orgId },
    include: { versions: { orderBy: { version: 'desc' } }, deal: { select: { clientId: true } } },
  })
  if (!p) throw new ApiError(404, 'Proposal not found')
  const clientId = p.clientId ?? p.deal?.clientId
  if (!clientId) throw new ApiError(400, 'This proposal has no client yet. It gets one when it’s accepted.')
  const version = p.versions.find((v) => v.version === p.acceptedVersion) ?? p.versions.find((v) => v.sentAt) ?? p.versions[0]
  const factor = percent / 100
  const items = version.items.map((i) => ({
    description: percent === 100 ? i.description : `${i.description} (${percent}%)`,
    details: i.details ?? null,
    hsn: i.hsn ?? null,
    quantity: num(i.quantity),
    unit: i.unit ?? null,
    rate: round2(num(i.rate) * factor),
    discountPct: num(i.discountPct),
    gstRate: num(i.gstRate),
  }))
  const inv = await createDraft(req.orgId, req.user.id, {
    clientId,
    proposalId: p.id,
    title: percent === 100 ? p.title : `${p.title} – ${percent}% ${percent < 100 ? 'advance' : ''}`.trim(),
    items,
  })
  return get(req, inv.id)
}

// ---------- The client's link ----------

export const publicView = async (token, { record }) => {
  const inv = await prisma.invoice.findUnique({ where: { token }, include: { client: { select: { name: true } } } })
  if (!inv || !inv.snapshot) throw new ApiError(404, 'This invoice link isn’t valid')
  if (record && !inv.viewedAt) await prisma.invoice.update({ where: { id: inv.id }, data: { viewedAt: new Date() } })
  return {
    number: inv.number,
    title: inv.title,
    status: inv.status,
    overdue: isOverdue(inv, await orgToday(inv.organizationId)),
    seller: { name: inv.seller?.legalName, bank: inv.seller?.bank ?? null },
    client: inv.client.name,
    issueDate: isoDate(inv.issueDate),
    dueDate: isoDate(inv.dueDate),
    total: num(inv.total),
    balance: Math.max(0, balanceOf(inv)),
    document: inv.snapshot,
  }
}

export const publicPdf = async (token) => {
  const inv = await prisma.invoice.findUnique({ where: { token } })
  if (!inv || !inv.snapshot) throw new ApiError(404, 'This invoice link isn’t valid')
  return pdfOf(inv.organizationId, inv)
}

// ---------- Choices for the forms ----------

/** Clients (with their state for GST), their projects, and accepted proposals not fully invoiced. */
export const options = async (req) => {
  const [clients, projects, proposals, settings] = await Promise.all([
    prisma.client.findMany({
      where: { organizationId: req.orgId, status: { not: 'churned' } },
      select: { id: true, name: true, state: true, gstin: true, email: true, contacts: { select: { email: true, isPrimary: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.project.findMany({ where: { organizationId: req.orgId, clientId: { not: null } }, select: { id: true, name: true, clientId: true }, orderBy: { name: 'asc' } }),
    prisma.proposal.findMany({
      where: { organizationId: req.orgId, status: 'accepted' },
      select: { id: true, number: true, title: true, value: true, clientId: true, deal: { select: { clientId: true } }, invoices: { select: { total: true, status: true } } },
      orderBy: { respondedAt: 'desc' },
    }),
    loadSettings(req.orgId),
  ])
  return {
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      state: canonicalState(c.state) ?? stateFromGstin(c.gstin),
      gstin: c.gstin,
      hasEmail: !!(c.email || c.contacts.some((k) => k.email)),
    })),
    projects,
    proposals: proposals.map((p) => ({
      id: p.id,
      number: p.number,
      title: p.title,
      clientId: p.clientId ?? p.deal?.clientId ?? null,
      value: num(p.value),
      invoiced: round2(p.invoices.filter((i) => i.status !== 'cancelled').reduce((s, i) => s + num(i.total), 0)),
    })),
    seller: { state: settings.state, dueDays: settings.dueDays, notes: settings.notes, terms: settings.terms },
  }
}
