import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { reminderEmail, statementEmail } from '../mail/templates/invoice.js'
import ApiError from '../utils/ApiError.js'
import { DEFAULT_PAGE } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import { renderFile } from './document.service.js'
import { dayIn, orgToday } from './hr.service.js'
import { balanceOf, round2 } from './invoiceCalc.js'
import {
  billingEmails,
  createDraft,
  daysBetween,
  findInvoice,
  invoiceLink,
  isOverdue,
  isoDate,
  issue,
  loadSettings,
  longDate,
  pdfOf,
  sendOne,
  toDbDate,
} from './invoice.service.js'
import { money } from './payrollCalc.js'
import { recordError } from './systemError.service.js'

// Invoices in bulk, client statements, recurring invoices and the daily job (recurring + reminders).

const num = (d) => (d == null ? 0 : Number(d))
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// ---------- Bulk ----------

/** Drafts for many clients at once: the same items, or per-client items. */
export const bulkCreate = async (req, { clientIds, items, perClient, issueDate, dueDays, title, notes, projectByClient }) => {
  const created = []
  for (const clientId of [...new Set(clientIds)]) {
    const inv = await createDraft(req.orgId, req.user.id, {
      clientId,
      items: perClient?.[clientId] ?? items,
      issueDate,
      dueDays,
      title: title ?? null,
      notes,
      projectId: projectByClient?.[clientId] ?? null,
    })
    created.push(inv.id)
  }
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created draft invoices for', target: `${created.length} client${created.length === 1 ? '' : 's'}` })
  return { created: created.length, ids: created }
}

/**
 * Emails many invoices, each to its own client (one email per invoice). Drafts are issued first.
 * One failure doesn't stop the rest; each comes back with its result.
 */
export const bulkSend = async (req, { ids, markOnly }) => {
  const results = []
  for (const id of [...new Set(ids)]) {
    try {
      const inv = await findInvoice(req.orgId, id)
      if (markOnly) {
        if (inv.status !== 'draft') {
          results.push({ id, number: inv.number, client: inv.client.name, ok: false, message: 'Already issued' })
          continue
        }
        const issued = await issue(req.orgId, id)
        await prisma.invoice.update({ where: { id }, data: { sentAt: new Date() } })
        results.push({ id, number: issued.number, client: inv.client.name, ok: true, message: 'Issued' })
        continue
      }
      const r = await sendOne(req, id)
      results.push({
        id,
        number: r.invoice.number,
        client: r.invoice.client.name,
        ok: r.delivered,
        message: r.delivered ? `Sent to ${r.to.join(', ')}` : 'Issued, but the email couldn’t be sent',
      })
    } catch (err) {
      results.push({ id, ok: false, message: err.message })
    }
  }
  const sent = results.filter((r) => r.ok).length
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: markOnly ? 'issued invoices in bulk:' : 'sent invoices in bulk:', target: `${sent} of ${results.length}` })
  return { sent, failed: results.length - sent, results }
}

// ---------- Statements & ageing ----------

const BUCKETS = [
  ['current', 'Not due', (d) => d <= 0],
  ['d30', '1–30 days', (d) => d > 0 && d <= 30],
  ['d60', '31–60 days', (d) => d > 30 && d <= 60],
  ['d90', '61–90 days', (d) => d > 60 && d <= 90],
  ['d90plus', 'Over 90 days', (d) => d > 90],
]

const ageing = (invoices, today) => {
  const out = Object.fromEntries(BUCKETS.map(([k]) => [k, 0]))
  for (const i of invoices) {
    const bal = balanceOf(i)
    if (bal <= 0.005 || !['sent', 'partially_paid'].includes(i.status)) continue
    const days = daysBetween(isoDate(i.dueDate), today)
    const [key] = BUCKETS.find(([, , test]) => test(days))
    out[key] = round2(out[key] + bal)
  }
  return out
}

/** Every client with issued invoices: invoiced, received, outstanding and ageing. */
export const clientsSummary = async (req) => {
  const today = await orgToday(req.orgId)
  const invoices = await prisma.invoice.findMany({
    where: { organizationId: req.orgId, status: { in: ['sent', 'partially_paid', 'paid'] } },
    include: { client: { select: { id: true, name: true, email: true, contacts: { select: { email: true, isPrimary: true } } } } },
  })
  const byClient = new Map()
  for (const i of invoices) {
    const list = byClient.get(i.clientId) ?? []
    list.push(i)
    byClient.set(i.clientId, list)
  }
  return [...byClient.values()]
    .map((list) => {
      const c = list[0].client
      return {
        client: { id: c.id, name: c.name },
        emails: billingEmails(c),
        invoiced: round2(list.reduce((s, i) => s + num(i.total), 0)),
        received: round2(list.reduce((s, i) => s + num(i.amountPaid) + num(i.tdsTotal), 0)),
        outstanding: round2(list.reduce((s, i) => s + Math.max(0, balanceOf(i)), 0)),
        overdue: round2(list.filter((i) => isOverdue(i, today)).reduce((s, i) => s + balanceOf(i), 0)),
        openInvoices: list.filter((i) => balanceOf(i) > 0.005).length,
        ageing: ageing(list, today),
      }
    })
    .sort((a, b) => b.outstanding - a.outstanding)
}

/** A client's ledger between two dates: invoices (debit), payments and credit notes (credit). */
export const statement = async (req, clientId, { from, to }) => {
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId: req.orgId }, include: { contacts: true } })
  if (!client) throw new ApiError(404, 'Client not found')
  const today = await orgToday(req.orgId)
  const end = to ?? today
  const start = from ?? `${Number(end.slice(0, 4)) - (Number(end.slice(5, 7)) >= 4 ? 0 : 1)}-04-01` // financial year start
  const invoices = await prisma.invoice.findMany({
    where: { organizationId: req.orgId, clientId, status: { in: ['sent', 'partially_paid', 'paid', 'cancelled'] }, number: { not: null } },
    include: { payments: true, creditNotes: true },
    orderBy: { issueDate: 'asc' },
  })
  const entries = []
  for (const i of invoices) {
    entries.push({ date: isoDate(i.issueDate), kind: 'invoice', ref: i.number, detail: i.title ?? '', debit: num(i.total), credit: 0, invoiceId: i.id })
    for (const p of i.payments) {
      entries.push({ date: isoDate(p.date), kind: 'payment', ref: p.reference ?? p.mode.replace('_', ' '), detail: `Payment for ${i.number}`, debit: 0, credit: num(p.amount), invoiceId: i.id })
      if (num(p.tds)) entries.push({ date: isoDate(p.date), kind: 'tds', ref: i.number, detail: `TDS deducted on ${i.number}`, debit: 0, credit: num(p.tds), invoiceId: i.id })
    }
    for (const c of i.creditNotes) entries.push({ date: isoDate(c.date), kind: 'credit_note', ref: c.number, detail: c.reason, debit: 0, credit: num(c.total), invoiceId: i.id })
  }
  entries.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'invoice' ? -1 : 1))
  const opening = round2(entries.filter((e) => e.date < start).reduce((s, e) => s + e.debit - e.credit, 0))
  let running = opening
  const rows = entries
    .filter((e) => e.date >= start && e.date <= end)
    .map((e) => {
      running = round2(running + e.debit - e.credit)
      return { ...e, balance: running }
    })
  const open = invoices.filter((i) => ['sent', 'partially_paid'].includes(i.status) && balanceOf(i) > 0.005)
  return {
    client: { id: client.id, name: client.name, legalName: client.legalName, gstin: client.gstin, emails: billingEmails(client) },
    from: start,
    to: end,
    opening,
    closing: running,
    rows,
    openInvoices: open.map((i) => ({ id: i.id, number: i.number, issueDate: isoDate(i.issueDate), dueDate: isoDate(i.dueDate), total: num(i.total), balance: balanceOf(i), overdue: isOverdue(i, today) })),
    ageing: ageing(invoices, today),
  }
}

const KIND = { invoice: 'Invoice', payment: 'Payment received', tds: 'TDS', credit_note: 'Credit note' }

export const statementPdf = async (req, clientId, range) => {
  const s = await statement(req, clientId, range)
  const settings = await loadSettings(req.orgId)
  const org = await prisma.organization.findUnique({ where: { id: req.orgId } })
  const r = (v) => `<p style="text-align: right">${v}</p>`
  const rows = s.rows
    .map((e) => `<tr><td><p>${longDate(e.date)}</p></td><td><p>${KIND[e.kind]}<br /><span style="color: #64748b; font-size: 9pt">${esc(e.ref)}${e.detail ? ` · ${esc(e.detail)}` : ''}</span></p></td><td>${r(e.debit ? money(e.debit) : '')}</td><td>${r(e.credit ? money(e.credit) : '')}</td><td>${r(money(e.balance))}</td></tr>`)
    .join('')
  const a = s.ageing
  const content = `<h1><span style="color: #1f3a5f">Statement of account</span></h1>
<p><strong>${esc(settings.legalName || org.name)}</strong>${settings.gstin ? ` · GSTIN ${esc(settings.gstin)}` : ''}</p>
<p>To: <strong>${esc(s.client.legalName || s.client.name)}</strong>${s.client.gstin ? ` · GSTIN ${esc(s.client.gstin)}` : ''}<br />Period: ${longDate(s.from)} to ${longDate(s.to)}</p>
<table><colgroup><col style="width: 15%" /><col style="width: 40%" /><col style="width: 15%" /><col style="width: 15%" /><col style="width: 15%" /></colgroup>
<thead><tr><th><p>Date</p></th><th><p>Particulars</p></th><th>${r('Debit (₹)')}</th><th>${r('Credit (₹)')}</th><th>${r('Balance (₹)')}</th></tr></thead><tbody>
<tr><td><p>${longDate(s.from)}</p></td><td><p>Opening balance</p></td><td><p></p></td><td><p></p></td><td>${r(money(s.opening))}</td></tr>
${rows}
<tr><td style="background-color: #eef2f7" colspan="4">${r('<strong>Closing balance</strong>')}</td><td style="background-color: #eef2f7">${r(`<strong>₹ ${money(s.closing)}</strong>`)}</td></tr>
</tbody></table>
<h3>Ageing of what’s due</h3>
<table><thead><tr><th>${r('Not due')}</th><th>${r('1–30 days')}</th><th>${r('31–60 days')}</th><th>${r('61–90 days')}</th><th>${r('Over 90 days')}</th></tr></thead>
<tbody><tr><td>${r(money(a.current))}</td><td>${r(money(a.d30))}</td><td>${r(money(a.d60))}</td><td>${r(money(a.d90))}</td><td>${r(money(a.d90plus))}</td></tr></tbody></table>`
  const file = await renderFile({ title: 'Statement', content, header: '', footer: '', page: DEFAULT_PAGE }, 'pdf')
  return { ...file, filename: `statement-${s.client.name.replace(/[^\w-]+/g, '-').toLowerCase()}-${s.to}.pdf`, statement: s }
}

/** Emails a client their statement with every open invoice attached, in one email. */
export const sendStatement = async (req, clientId, { to, message }) => {
  const file = await statementPdf(req, clientId, {})
  const s = file.statement
  const recipients = to?.length ? to : s.client.emails
  if (!recipients.length) throw new ApiError(400, `${s.client.name} has no email address. Add one in the CRM.`)
  const invoicePdfs = []
  for (const o of s.openInvoices) invoicePdfs.push(await pdfOf(req.orgId, await findInvoice(req.orgId, o.id)))
  const settings = await loadSettings(req.orgId)
  const overdue = round2(s.openInvoices.filter((o) => o.overdue).reduce((t, o) => t + o.balance, 0))
  const body =
    message ||
    `Hello,\n\nPlease find attached your statement of account${s.openInvoices.length ? ` and the ${s.openInvoices.length} open invoice${s.openInvoices.length === 1 ? '' : 's'}` : ''}. The balance due is ₹${money(s.closing)}.\n\nRegards,\n${req.user.name}\n${req.org.name}`
  const email = statementEmail({
    organizationName: req.org.name,
    senderName: req.user.name,
    senderEmail: req.user.email,
    clientName: s.client.name,
    outstanding: s.closing,
    overdue,
    count: s.openInvoices.length,
    message: body,
    bank: {
      accountName: settings.accountName || settings.legalName || req.org.name,
      bankName: settings.bankName,
      branch: settings.branch,
      accountNumber: settings.accountNumber,
      ifsc: settings.ifsc,
      upiId: settings.upiId,
    },
  })
  const delivered = await sendMail({
    to: recipients.join(', '),
    subject: `Statement of account · ${req.org.name}`,
    fromName: req.org.name,
    replyTo: req.user.email,
    attachments: [file, ...invoicePdfs].map((f) => ({ filename: f.filename, content: f.content, contentType: f.contentType })),
    ...email,
  })
  if (delivered) logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'sent a statement to', target: s.client.name })
  return {
    delivered,
    message: delivered
      ? `Statement and ${s.openInvoices.length} invoice${s.openInvoices.length === 1 ? '' : 's'} sent to ${recipients.join(', ')}`
      : 'The email couldn’t be sent (email isn’t set up on the server). Download the statement instead.',
  }
}

// ---------- Recurring ----------

const STEP_MONTHS = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 }

const dayOf = (iso) => Number(iso.slice(8, 10))

/**
 * n months later, on the given day of the month or the last one of a shorter month:
 * 31 Jan + 1 month → 28 Feb, and 28 Feb + 1 month on day 31 → 31 Mar.
 */
export const addMonths = (iso, n, day = dayOf(iso)) => {
  const [y, m] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(day, last))
  return isoDate(t)
}

const recurringOut = (r) => ({
  id: r.id,
  title: r.title,
  client: r.client ? { id: r.client.id, name: r.client.name } : null,
  project: r.project ?? null,
  items: r.items,
  frequency: r.frequency,
  nextDate: isoDate(r.nextDate),
  endDate: isoDate(r.endDate),
  dueDays: r.dueDays,
  autoSend: r.autoSend,
  active: r.active,
  notes: r.notes,
  lastRunAt: r.lastRunAt,
  invoiceCount: r._count?.invoices ?? 0,
  amount: round2(
    r.items.reduce((s, i) => s + num(i.quantity) * num(i.rate) * (1 - num(i.discountPct) / 100) * (1 + num(i.gstRate) / 100), 0),
  ),
})

const recurringInclude = { client: { select: { id: true, name: true } }, project: { select: { id: true, name: true } }, _count: { select: { invoices: true } } }

export const listRecurring = async (req) =>
  (await prisma.recurringInvoice.findMany({ where: { organizationId: req.orgId }, include: recurringInclude, orderBy: [{ active: 'desc' }, { nextDate: 'asc' }] })).map(recurringOut)

const findRecurring = async (req, id) => {
  const r = await prisma.recurringInvoice.findFirst({ where: { id, organizationId: req.orgId } })
  if (!r) throw new ApiError(404, 'Recurring invoice not found')
  return r
}

export const createRecurring = async (req, data) => {
  if (!(await prisma.client.findFirst({ where: { id: data.clientId, organizationId: req.orgId } }))) throw new ApiError(400, 'That client no longer exists')
  const r = await prisma.recurringInvoice.create({
    data: { ...data, nextDate: toDbDate(data.nextDate), dayOfMonth: dayOf(data.nextDate), endDate: toDbDate(data.endDate ?? null), organizationId: req.orgId, createdById: req.user.id },
    include: recurringInclude,
  })
  return recurringOut(r)
}

export const updateRecurring = async (req, id, data) => {
  const current = await findRecurring(req, id)
  // The form sends every field: only a date that really changed sets a new day of the month.
  const moved = data.nextDate && data.nextDate !== isoDate(current.nextDate)
  const r = await prisma.recurringInvoice.update({
    where: { id },
    data: {
      ...data,
      ...(data.nextDate ? { nextDate: toDbDate(data.nextDate) } : {}),
      ...(moved ? { dayOfMonth: dayOf(data.nextDate) } : {}),
      ...(data.endDate !== undefined ? { endDate: toDbDate(data.endDate) } : {}),
    },
    include: recurringInclude,
  })
  return recurringOut(r)
}

export const removeRecurring = async (req, id) => {
  await findRecurring(req, id)
  await prisma.recurringInvoice.delete({ where: { id } })
}

/**
 * Makes one invoice from a schedule and moves it to the next date, both or neither: if the invoice
 * can't be made, the date stays due and the next run tries again.
 */
const runSchedule = async (r, today, actor) => {
  const day = r.dayOfMonth ?? dayOf(isoDate(r.nextDate))
  const next = addMonths(isoDate(r.nextDate), STEP_MONTHS[r.frequency], day)
  const ended = r.endDate && next > isoDate(r.endDate)
  const draft = {
    clientId: r.clientId,
    projectId: r.projectId,
    recurringId: r.id,
    title: `${r.title} – ${new Date(`${isoDate(r.nextDate)}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`,
    items: r.items,
    issueDate: isoDate(r.nextDate) < today ? today : isoDate(r.nextDate),
    dueDays: r.dueDays,
    notes: r.notes ?? undefined,
  }
  const inv = await prisma.$transaction(
    async (tx) => {
      const { count } = await tx.recurringInvoice.updateMany({
        where: { id: r.id, nextDate: r.nextDate, active: true },
        data: { nextDate: toDbDate(next), dayOfMonth: day, lastRunAt: new Date(), ...(ended ? { active: false } : {}) },
      })
      return count ? createDraft(r.organizationId, r.createdById, draft, tx) : null
    },
    { maxWait: 10000, timeout: 20000 },
  )
  if (!inv) return null // another server already did it
  if (r.autoSend && actor) {
    try {
      await sendOne(actor, inv.id)
    } catch (err) {
      console.error(`[invoices] recurring ${r.id}: couldn’t send ${inv.id}:`, err.message)
      recordError('job', 'recurring invoice: sending', err)
    }
  }
  return inv.id
}

/** "Create now" from the page, without waiting for the date. */
export const runRecurringNow = async (req, id) => {
  const r = await findRecurring(req, id)
  if (!r.active) throw new ApiError(409, 'This schedule is paused')
  const invoiceId = await runSchedule(r, await orgToday(req.orgId), r.autoSend ? req : null)
  return { invoiceId, recurring: recurringOut(await prisma.recurringInvoice.findUnique({ where: { id }, include: recurringInclude })) }
}

// ---------- Daily job ----------

/** A request-like context for sending on the organization's behalf (as the schedule's creator). */
const actorFor = async (organizationId, userId) => {
  const [org, user] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId } }),
    userId ? prisma.user.findUnique({ where: { id: userId } }) : null,
  ])
  if (!user?.isActive) return null
  return { orgId: organizationId, org, user, permissions: new Set() }
}

const sendReminder = async (inv, { settings: s, organization, today, now }) => {
  const days = s?.reminderDays ?? [3, 10, 20]
  if (s && !s.remindersOn) return false
  if (balanceOf(inv) <= 0.005 || inv.reminderCount >= days.length) return false
  const late = daysBetween(isoDate(inv.dueDate), today)
  if (late < days[inv.reminderCount]) return false
  // At most one reminder a day.
  if (inv.lastReminderAt && now.getTime() - inv.lastReminderAt.getTime() < 20 * 3600000) return false
  const to = billingEmails(inv.client)
  const file = to.length ? await pdfOf(inv.organizationId, inv) : null
  // Each step once: claimed when everything is ready to send, so a failed PDF is tried again.
  const { count } = await prisma.invoice.updateMany({
    where: { id: inv.id, reminderCount: inv.reminderCount },
    data: { reminderCount: inv.reminderCount + 1, lastReminderAt: now },
  })
  if (!count || !file) return false
  const sender = inv.createdById ? await prisma.user.findUnique({ where: { id: inv.createdById } }) : null
  const email = reminderEmail({
    organizationName: organization.name,
    senderName: sender?.name ?? organization.name,
    senderEmail: sender?.email ?? s?.email ?? '',
    number: inv.number,
    balance: balanceOf(inv),
    dueDate: longDate(isoDate(inv.dueDate)),
    daysOverdue: late,
    link: invoiceLink(inv.token),
    bank: inv.seller?.bank,
    filename: file.filename,
  })
  return sendMail({
    to: to.join(', '),
    fromName: organization.name,
    ...(sender?.email ? { replyTo: sender.email } : {}),
    attachments: [{ filename: file.filename, content: file.content, contentType: file.contentType }],
    ...email,
  })
}

export const runInvoiceJob = async (now = new Date()) => {
  let created = 0
  let reminded = 0
  const organizations = new Map((await prisma.organization.findMany({ select: { id: true, name: true, timeZone: true } })).map((o) => [o.id, o]))
  const todayOf = (organizationId) => dayIn(organizations.get(organizationId).timeZone, now)
  // Time zones are at most a day ahead of UTC: fetch up to tomorrow, then go by each organization's date.
  const tomorrow = toDbDate(isoDate(new Date(now.getTime() + 86400000)))

  // Recurring invoices due today (or missed while the server was down).
  const due = await prisma.recurringInvoice.findMany({ where: { active: true, nextDate: { lte: tomorrow } } })
  for (const r of due) {
    try {
      const today = todayOf(r.organizationId)
      if (isoDate(r.nextDate) > today) continue
      if (r.endDate && r.nextDate > r.endDate) {
        await prisma.recurringInvoice.update({ where: { id: r.id }, data: { active: false } })
        continue
      }
      const actor = r.autoSend ? await actorFor(r.organizationId, r.createdById) : null
      if (await runSchedule(r, today, actor)) created++
    } catch (err) {
      console.error(`[invoices] recurring ${r.id} failed, will try again:`, err.message)
      recordError('job', 'recurring invoice', err)
    }
  }

  // Overdue reminders to clients, at the organization's days after the due date.
  const settingsByOrg = new Map((await prisma.invoiceSettings.findMany()).map((s) => [s.organizationId, s]))
  const overdue = await prisma.invoice.findMany({
    where: { status: { in: ['sent', 'partially_paid'] }, dueDate: { lt: tomorrow } },
    include: { client: { include: { contacts: true } } },
  })
  for (const inv of overdue) {
    try {
      const context = { settings: settingsByOrg.get(inv.organizationId), organization: organizations.get(inv.organizationId), today: todayOf(inv.organizationId), now }
      if (await sendReminder(inv, context)) reminded++
    } catch (err) {
      console.error(`[invoices] reminder for ${inv.id} failed:`, err.message)
      recordError('job', 'overdue reminder', err)
    }
  }
  return { created, reminded }
}
