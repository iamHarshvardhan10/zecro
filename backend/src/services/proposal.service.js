import { randomBytes } from 'node:crypto'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { proposalEmail, proposalOwnerEmail } from '../mail/templates/proposal.js'
import ApiError from '../utils/ApiError.js'
import { DEFAULT_PAGE, fillFields, sanitizeDocumentHtml } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import { inr, postAppUpdate } from './connectApp.js'
import { dealAccepted, dealProposalSent, recordActivity } from './crm.service.js'
import { renderFile } from './document.service.js'
import { dayIn, orgTimeZone, orgToday } from './hr.service.js'
import { notify } from './notification.service.js'
import { amountInWords, money } from './payrollCalc.js'

// Proposals (see the Proposal model). Who can do what:
//   proposals.view    sees proposals (only their own, or for clients they own, without crm.all)
//   proposals.manage  creates, edits, sends, revises and deletes them; manages sections and settings
//   the client        reads the latest sent version at /p/<token> and accepts or declines it
// Editing a proposal's text happens in the Documents editor (documents.manage).

const ALL = 'crm.all'
const num = (d) => (d == null ? 0 : Number(d))
const round2 = (n) => Math.round(n * 100) / 100
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : iso)
const addDays = (iso, n) => isoDate(new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86400000))
const longDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const OPEN = ['sent', 'viewed']
export const publicLink = (token) => `${env.CLIENT_URL}/p/${token}`

// ---------- Visibility ----------

export const scope = (req) =>
  req.permissions.has(ALL) ? {} : { OR: [{ ownerId: req.user.id }, { client: { ownerId: req.user.id } }, { deal: { ownerId: req.user.id } }] }

// ---------- Settings & numbering ----------

const DEFAULT_SETTINGS = { prefix: 'PRO-', nextNumber: 1, numberYear: null, validityDays: 30, reminderDays: 3, templateId: null, emailMessage: null }

const settingsOut = (s) => ({
  prefix: s.prefix,
  nextNumber: s.nextNumber,
  validityDays: s.validityDays,
  reminderDays: s.reminderDays,
  templateId: s.templateId,
  emailMessage: s.emailMessage,
})

export const loadSettings = async (organizationId) =>
  settingsOut((await prisma.proposalSettings.findUnique({ where: { organizationId } })) ?? DEFAULT_SETTINGS)

export const getSettings = (req) => loadSettings(req.orgId)

export const updateSettings = async (req, data) => {
  if (data.templateId) {
    const t = await prisma.documentTemplate.findFirst({ where: { id: data.templateId, organizationId: req.orgId } })
    if (!t) throw new ApiError(400, 'That template no longer exists')
  }
  const row = await prisma.proposalSettings.upsert({
    where: { organizationId: req.orgId },
    create: { ...DEFAULT_SETTINGS, ...data, organizationId: req.orgId },
    update: data,
  })
  return settingsOut(row)
}

/** PRO-2026-001: the counter starts again at 1 each calendar year. Inside a transaction. */
const nextNumber = async (tx, organizationId, year) => {
  await tx.proposalSettings.upsert({ where: { organizationId }, create: { ...DEFAULT_SETTINGS, organizationId }, update: {} })
  await tx.$queryRaw`SELECT id FROM "ProposalSettings" WHERE "organizationId" = ${organizationId} FOR UPDATE`
  const s = await tx.proposalSettings.findUnique({ where: { organizationId } })
  const n = s.numberYear === year ? s.nextNumber : 1
  await tx.proposalSettings.update({ where: { organizationId }, data: { nextNumber: n + 1, numberYear: year } })
  return `${s.prefix}${year}-${String(n).padStart(3, '0')}`
}

// ---------- Pricing ----------

/** Line amounts and totals. Discount comes off before GST. */
export const priceItems = (items) => {
  const lines = items.map((i) => {
    const base = round2(num(i.quantity) * num(i.rate))
    const discount = round2((base * num(i.discountPct)) / 100)
    const taxable = round2(base - discount)
    const tax = round2((taxable * num(i.gstRate)) / 100)
    return { ...i, base, discount, taxable, tax, total: round2(taxable + tax) }
  })
  const byRate = new Map()
  for (const l of lines) if (l.tax) byRate.set(num(l.gstRate), round2((byRate.get(num(l.gstRate)) ?? 0) + l.tax))
  const subtotal = round2(lines.reduce((s, l) => s + l.base, 0))
  const discountTotal = round2(lines.reduce((s, l) => s + l.discount, 0))
  const taxTotal = round2(lines.reduce((s, l) => s + l.tax, 0))
  return {
    lines,
    subtotal,
    discountTotal,
    taxTotal,
    taxByRate: [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rate, amount]) => ({ rate, amount })),
    total: round2(subtotal - discountTotal + taxTotal),
  }
}

const right = (html, bold) => `<p style="text-align: right">${bold ? `<strong>${html}</strong>` : html}</p>`
const SHADE = 'background-color: #eef2f7'

/** The pricing_table field: items, discount, GST by rate and the total, with the amount in words. */
const pricingTable = (p) => {
  const anyDiscount = p.discountTotal > 0
  const cols = anyDiscount ? 7 : 6
  // The item column gets the room; the header row repeats on every page (thead).
  const widths = anyDiscount ? [5, 39, 11, 13, 9, 8, 15] : [5, 46, 11, 14, 9, 15]
  const colgroup = `<colgroup>${widths.map((w) => `<col style="width: ${w}%" />`).join('')}</colgroup>`
  const head = `<tr><th><p>#</p></th><th><p>Item</p></th><th>${right('Qty')}</th><th>${right('Rate (₹)')}</th>${anyDiscount ? `<th>${right('Disc.')}</th>` : ''}<th>${right('GST')}</th><th>${right('Amount (₹)')}</th></tr>`
  const rows = p.lines
    .map(
      (l, i) =>
        `<tr><td><p>${i + 1}</p></td><td><p><strong>${esc(l.description)}</strong>${l.details ? `<br /><span style="color: #64748b; font-size: 9pt">${esc(l.details).replace(/\r?\n/g, '<br />')}</span>` : ''}</p></td><td>${right(`${num(l.quantity)}${l.unit ? ` ${esc(l.unit)}` : ''}`)}</td><td>${right(money(num(l.rate)))}</td>${anyDiscount ? `<td>${right(num(l.discountPct) ? `${num(l.discountPct)}%` : '—')}</td>` : ''}<td>${right(`${num(l.gstRate)}%`)}</td><td>${right(money(l.taxable))}</td></tr>`,
    )
    .join('')
  const span = cols - 1
  const sum = (label, value, bold = false, style = '') =>
    `<tr><td colspan="${span}"${style ? ` style="${style}"` : ''}>${right(label, bold)}</td><td${style ? ` style="${style}"` : ''}>${right(value, bold)}</td></tr>`
  return `<table>${colgroup}<thead>${head}</thead><tbody>${rows}
${sum('Subtotal', money(p.subtotal))}
${anyDiscount ? sum('Discount', `− ${money(p.discountTotal)}`) : ''}
${p.taxByRate.map((t) => sum(`GST @ ${t.rate}%`, money(t.amount))).join('')}
${sum('Total', `₹ ${money(p.total)}`, true, SHADE)}
</tbody></table>
<p><span style="color: #64748b; font-size: 9pt">Amount in words: Rupees ${esc(amountInWords(p.total))} only</span></p>`
}

// ---------- Building a version's document ----------

const AUTO = /^(org\.|sender\.|today$|page$|numpages$)/

const fillValues = async (organizationId, sender, proposal, priced) => {
  const [today, org, client, deal] = await Promise.all([
    orgToday(organizationId),
    prisma.organization.findUnique({ where: { id: organizationId } }),
    proposal.clientId ? prisma.client.findUnique({ where: { id: proposal.clientId } }) : null,
    proposal.dealId ? prisma.lead.findUnique({ where: { id: proposal.dealId } }) : null,
  ])
  const company = client?.name ?? deal?.company ?? ''
  const address = client ? [client.billingAddress, [client.city, client.state].filter(Boolean).join(', '), client.country].filter(Boolean).join('\n') : ''
  return {
    'org.name': org.name,
    'org.address': org.address ?? '',
    'org.phone': org.phone ?? '',
    'org.website': org.website ?? '',
    'sender.name': sender?.name ?? '',
    'sender.email': sender?.email ?? '',
    today: longDate(today),
    proposal_number: proposal.number,
    proposal_title: proposal.title,
    project_name: proposal.title,
    proposal_date: longDate(today),
    valid_until: longDate(isoDate(proposal.validUntil)),
    client_company: company,
    client_name: proposal.recipientName || company,
    contact_name: proposal.recipientName ?? '',
    client_address: address,
    client_gstin: client?.gstin ?? '',
    subtotal: money(priced.subtotal),
    discount_total: money(priced.discountTotal),
    tax_total: money(priced.taxTotal),
    total_amount: money(priced.total),
    total_words: amountInWords(priced.total),
  }
}

/** The document body / header / footer / fields for a version, filled from the template. */
const buildDocument = async (organizationId, sender, proposal, template, items) => {
  const priced = priceItems(items)
  const values = Object.fromEntries(Object.entries(await fillValues(organizationId, sender, proposal, priced)).filter(([, v]) => v !== ''))
  const table = pricingTable(priced)
  let content = template.content || ''
  // A template without a pricing field still gets the table, at the end.
  if (!content.includes('data-field="pricing_table"')) content += `<h2>Pricing</h2><p><span data-field="pricing_table" data-label="Pricing table">[Pricing table]</span></p>`
  const blocks = { pricing_table: table }
  const remaining = (template.fields ?? []).filter((f) => !(f.key in values) && f.key !== 'pricing_table')
  for (const html of [content, template.header, template.footer]) {
    for (const [, key, label] of (html ?? '').matchAll(/<span data-field="([^"]+)"(?:[^>]*?data-label="([^"]*)")?/g)) {
      if (key in values || key === 'pricing_table' || AUTO.test(key) || remaining.some((f) => f.key === key)) continue
      remaining.push({ key, label: label || key, type: 'text', defaultValue: '' })
    }
  }
  return {
    priced,
    doc: {
      title: `${proposal.number} · ${proposal.title}`.slice(0, 150),
      category: 'proposal',
      templateId: template.id,
      content: fillFields(content, values, blocks),
      header: fillFields(template.header ?? '', values, blocks),
      footer: fillFields(template.footer ?? '', values, blocks),
      page: template.page ?? DEFAULT_PAGE,
      fields: remaining,
      status: 'draft',
    },
  }
}

const findTemplate = async (organizationId, id) => {
  const t = id ? await prisma.documentTemplate.findFirst({ where: { id, organizationId } }) : null
  if (!t) throw new ApiError(400, 'Choose the proposal template (Proposals → Settings, or pick one on the proposal)')
  return t
}

// ---------- Reading ----------

const include = {
  client: { select: { id: true, name: true, ownerId: true } },
  deal: { select: { id: true, title: true, stage: true, company: true } },
  owner: { select: { id: true, name: true, email: true } },
  template: { select: { id: true, name: true } },
  versions: {
    orderBy: { version: 'desc' },
    include: {
      document: { select: { id: true, updatedAt: true, fields: true } },
      createdBy: { select: { id: true, name: true } },
    },
  },
}

const effectiveStatus = (p, today) =>
  OPEN.includes(p.status) && p.validUntil && isoDate(p.validUntil) < today ? 'expired' : p.status

const summaryOut = (p, today) => ({
  id: p.id,
  number: p.number,
  title: p.title,
  status: effectiveStatus(p, today),
  client: p.client ? { id: p.client.id, name: p.client.name } : null,
  deal: p.deal ? { id: p.deal.id, title: p.deal.title, stage: p.deal.stage } : null,
  company: p.client?.name ?? p.deal?.company ?? null,
  recipientName: p.recipientName,
  recipientEmail: p.recipientEmail,
  owner: p.owner ? { id: p.owner.id, name: p.owner.name } : null,
  value: num(p.value),
  validUntil: isoDate(p.validUntil),
  version: p.version,
  sentAt: p.sentAt,
  firstViewedAt: p.firstViewedAt,
  lastViewedAt: p.lastViewedAt,
  viewCount: p.viewCount,
  respondedAt: p.respondedAt,
  updatedAt: p.updatedAt,
})

const detailOut = (p, today) => {
  const latest = p.versions[0]
  return {
    ...summaryOut(p, today),
    template: p.template,
    link: publicLink(p.token),
    acceptedName: p.acceptedName,
    acceptedEmail: p.acceptedEmail,
    acceptedVersion: p.acceptedVersion,
    declineReason: p.declineReason,
    latest: latest
      ? {
          version: latest.version,
          documentId: latest.documentId,
          items: latest.items,
          ...priceItems(latest.items),
          sentAt: latest.sentAt,
          // The text was changed in the editor after it was made from the template.
          editedSinceBuild: latest.document.updatedAt.getTime() - latest.builtAt.getTime() > 2000,
          unfilled: (latest.document.fields ?? []).map((f) => f.label),
        }
      : null,
    versions: p.versions.map((v) => ({
      version: v.version,
      documentId: v.documentId,
      total: num(v.total),
      sentAt: v.sentAt,
      createdBy: v.createdBy,
      createdAt: v.createdAt,
    })),
  }
}

export const list = async (req) => {
  const rows = await prisma.proposal.findMany({
    where: { organizationId: req.orgId, ...scope(req) },
    include: { client: include.client, deal: include.deal, owner: include.owner },
    orderBy: { updatedAt: 'desc' },
  })
  const timeZone = await orgTimeZone(req.orgId)
  const today = dayIn(timeZone)
  const proposals = rows.map((p) => summaryOut(p, today))
  const monthStart = `${today.slice(0, 7)}-01`
  const decided = proposals.filter((p) => p.status === 'accepted' || p.status === 'declined')
  return {
    proposals,
    stats: {
      awaiting: proposals.filter((p) => OPEN.includes(p.status)).length,
      awaitingValue: round2(proposals.filter((p) => OPEN.includes(p.status)).reduce((s, p) => s + p.value, 0)),
      acceptedThisMonth: round2(
        proposals.filter((p) => p.status === 'accepted' && p.respondedAt && dayIn(timeZone, p.respondedAt) >= monthStart).reduce((s, p) => s + p.value, 0),
      ),
      acceptRate: decided.length ? Math.round((decided.filter((p) => p.status === 'accepted').length / decided.length) * 100) : null,
      expiringSoon: proposals.filter((p) => OPEN.includes(p.status) && p.validUntil && p.validUntil <= addDays(today, 7)).length,
    },
  }
}

const find = async (req, id) => {
  const p = await prisma.proposal.findFirst({ where: { id, organizationId: req.orgId, ...scope(req) }, include })
  if (!p) throw new ApiError(404, 'Proposal not found')
  return p
}

export const get = async (req, id) => detailOut(await find(req, id), await orgToday(req.orgId))

/** Clients, deals and templates to choose from in the proposal form. */
export const options = async (req) => {
  const seesAll = req.permissions.has(ALL)
  const [clients, deals, templates, settings] = await Promise.all([
    prisma.client.findMany({
      where: { organizationId: req.orgId, ...(seesAll ? {} : { OR: [{ ownerId: req.user.id }, { leads: { some: { ownerId: req.user.id } } }] }) },
      select: { id: true, name: true, contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { name: true, email: true, isPrimary: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.lead.findMany({
      where: {
        organizationId: req.orgId,
        stage: { in: ['new', 'qualified', 'proposal', 'negotiation'] },
        ...(seesAll ? {} : { OR: [{ ownerId: req.user.id }, { client: { ownerId: req.user.id } }] }),
      },
      select: { id: true, title: true, clientId: true, company: true, contact: true, contactEmail: true, value: true },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.documentTemplate.findMany({
      where: { organizationId: req.orgId, category: { in: ['proposal', 'quotation'] } },
      select: { id: true, name: true, category: true },
      orderBy: { name: 'asc' },
    }),
    loadSettings(req.orgId),
  ])
  return { clients, deals: deals.map((d) => ({ ...d, value: num(d.value) })), templates, settings }
}

// ---------- Create & edit ----------

const checkLinks = async (req, { clientId, dealId }) => {
  if (clientId && !(await prisma.client.findFirst({ where: { id: clientId, organizationId: req.orgId } }))) throw new ApiError(400, 'That client no longer exists')
  if (dealId) {
    const deal = await prisma.lead.findFirst({ where: { id: dealId, organizationId: req.orgId } })
    if (!deal) throw new ApiError(400, 'That deal no longer exists')
    return deal
  }
  return null
}

export const create = async (req, data) => {
  const deal = await checkLinks(req, data)
  const clientId = data.clientId ?? deal?.clientId ?? null
  if (!clientId && !deal) throw new ApiError(400, 'Choose a client or a deal')
  const settings = await loadSettings(req.orgId)
  const template = await findTemplate(req.orgId, data.templateId ?? settings.templateId)
  const today = await orgToday(req.orgId)
  const validUntil = data.validUntil ?? addDays(today, settings.validityDays)

  const id = await prisma.$transaction(async (tx) => {
    const number = await nextNumber(tx, req.orgId, Number(today.slice(0, 4)))
    const draft = {
      number,
      title: data.title,
      clientId,
      dealId: data.dealId ?? null,
      recipientName: data.recipientName ?? null,
      validUntil: toDbDate(validUntil),
    }
    const { priced, doc } = await buildDocument(req.orgId, req.user, draft, template, data.items)
    const document = await tx.document.create({ data: { ...doc, organizationId: req.orgId, createdById: req.user.id } })
    const p = await tx.proposal.create({
      data: {
        ...draft,
        organizationId: req.orgId,
        ownerId: req.user.id,
        templateId: template.id,
        recipientEmail: data.recipientEmail ?? null,
        value: priced.total,
        token: randomBytes(24).toString('base64url'),
        versions: {
          create: {
            version: 1,
            documentId: document.id,
            items: data.items,
            subtotal: priced.subtotal,
            discountTotal: priced.discountTotal,
            taxTotal: priced.taxTotal,
            total: priced.total,
            createdById: req.user.id,
          },
        },
      },
    })
    return p.id
  })
  const p = await find(req, id)
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created proposal', target: `${p.number} · ${p.title}` })
  return detailOut(p, today)
}

/** Edits the details and pricing of the latest version while it is a draft; rebuilds its document. */
export const update = async (req, id, data) => {
  const p = await find(req, id)
  const latest = p.versions[0]
  if (latest.sentAt) throw new ApiError(409, `Version ${latest.version} was already sent. Revise the proposal to change it.`)
  await checkLinks(req, { clientId: data.clientId, dealId: data.dealId })
  const template = await findTemplate(req.orgId, data.templateId ?? p.templateId)
  const next = {
    number: p.number,
    title: data.title ?? p.title,
    clientId: data.clientId !== undefined ? data.clientId : p.clientId,
    dealId: data.dealId !== undefined ? data.dealId : p.dealId,
    recipientName: data.recipientName !== undefined ? data.recipientName : p.recipientName,
    validUntil: data.validUntil !== undefined ? toDbDate(data.validUntil) : p.validUntil,
  }
  if (!next.clientId && !next.dealId) throw new ApiError(400, 'Choose a client or a deal')
  const items = data.items ?? latest.items
  const { priced, doc } = await buildDocument(req.orgId, req.user, next, template, items)
  await prisma.$transaction([
    prisma.document.update({ where: { id: latest.documentId }, data: doc }),
    prisma.proposalVersion.update({
      where: { id: latest.id },
      data: { items, subtotal: priced.subtotal, discountTotal: priced.discountTotal, taxTotal: priced.taxTotal, total: priced.total, builtAt: new Date() },
    }),
    prisma.proposal.update({
      where: { id },
      data: {
        ...next,
        templateId: template.id,
        recipientEmail: data.recipientEmail !== undefined ? data.recipientEmail : p.recipientEmail,
        value: priced.total,
      },
    }),
  ])
  return get(req, id)
}

/** A new version from the latest one (its edited text and pricing), as a draft. */
export const revise = async (req, id) => {
  const p = await find(req, id)
  const latest = p.versions[0]
  if (!latest.sentAt) throw new ApiError(409, `Version ${latest.version} hasn’t been sent yet; edit it instead`)
  if (p.status === 'accepted') throw new ApiError(409, 'This proposal was accepted. Make a new proposal for further work.')
  const source = await prisma.document.findUnique({ where: { id: latest.documentId } })
  await prisma.$transaction(async (tx) => {
    const copy = await tx.document.create({
      data: {
        organizationId: req.orgId,
        templateId: source.templateId,
        title: `${p.number} v${latest.version + 1} · ${p.title}`.slice(0, 150),
        category: 'proposal',
        content: source.content,
        header: source.header,
        footer: source.footer,
        page: source.page,
        fields: source.fields,
        status: 'draft',
        createdById: req.user.id,
      },
    })
    await tx.proposalVersion.create({
      data: {
        proposalId: id,
        version: latest.version + 1,
        documentId: copy.id,
        items: latest.items,
        subtotal: latest.subtotal,
        discountTotal: latest.discountTotal,
        taxTotal: latest.taxTotal,
        total: latest.total,
        createdById: req.user.id,
      },
    })
    await tx.proposal.update({ where: { id }, data: { version: latest.version + 1, status: 'draft', reminderSentAt: null, declineReason: null, respondedAt: null } })
  })
  return get(req, id)
}

export const remove = async (req, id) => {
  const p = await find(req, id)
  if (p.status === 'accepted') throw new ApiError(409, 'An accepted proposal is kept as a record and can’t be deleted')
  const documentIds = p.versions.map((v) => v.documentId)
  await prisma.$transaction([prisma.proposal.delete({ where: { id } }), prisma.document.deleteMany({ where: { id: { in: documentIds } } })])
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted proposal', target: p.number })
}

// ---------- Sending ----------

const markVersionSent = async (p, sentAt) => {
  const [today, settings] = await Promise.all([orgToday(p.organizationId), loadSettings(p.organizationId)])
  await prisma.$transaction([
    prisma.proposalVersion.update({ where: { id: p.versions[0].id }, data: { sentAt } }),
    prisma.proposal.update({
      where: { id: p.id },
      data: {
        // A resend of a version already viewed stays "viewed".
        status: p.status === 'viewed' && p.versions[0].sentAt ? 'viewed' : 'sent',
        sentAt,
        reminderSentAt: null,
        validUntil: p.validUntil ?? toDbDate(addDays(today, settings.validityDays)),
      },
    }),
  ])
  await dealProposalSent(p.organizationId, p.dealId)
}

const assertSendable = (p, today) => {
  if (p.status === 'accepted') throw new ApiError(409, 'This proposal was already accepted')
  if (p.validUntil && isoDate(p.validUntil) < today) throw new ApiError(400, 'The valid-until date has passed. Revise the proposal and set a new date.')
  const unfilled = p.versions[0].document.fields ?? []
  if (unfilled.length) throw new ApiError(400, `Fill in ${unfilled.map((f) => f.label).join(', ')} in the editor first`)
}

/** Emails the latest version to the client: the PDF plus the link to view and accept online. */
export const send = async (req, id, { to, cc, subject, message }) => {
  const p = await find(req, id)
  const today = await orgToday(req.orgId)
  assertSendable(p, today)
  const document = await prisma.document.findUnique({ where: { id: p.versions[0].documentId } })
  const file = await renderFile(document, 'pdf')
  const filename = `${p.number}${p.version > 1 ? `-v${p.version}` : ''}.pdf`
  const settings = await loadSettings(req.orgId)
  const greeting = p.recipientName ? `Dear ${p.recipientName.split(' ')[0]},` : 'Hello,'
  const body =
    message ||
    settings.emailMessage ||
    `${greeting}\n\nThank you for the opportunity. Please find our proposal for ${p.title} attached. You can read it and accept it online using the button below.\n\nHappy to answer any questions.\n\nRegards,\n${req.user.name}\n${req.org.name}`
  const email = proposalEmail({
    organizationName: req.org.name,
    senderName: req.user.name,
    senderEmail: req.user.email,
    number: p.number,
    title: p.title,
    total: num(p.value),
    validUntil: longDate(isoDate(p.validUntil) ?? addDays(today, settings.validityDays)),
    message: body,
    link: publicLink(p.token),
    filename,
  })
  const finalSubject = subject || `Proposal ${p.number}: ${p.title} · ${req.org.name}`
  const delivered = await sendMail({
    to: to.join(', '),
    cc,
    subject: finalSubject,
    fromName: req.org.name,
    replyTo: req.user.email,
    attachments: [{ filename, content: file.content, contentType: file.contentType }],
    ...email,
  })
  await prisma.documentEmail.create({
    data: { organizationId: req.orgId, documentId: document.id, to, cc: cc ?? [], subject: finalSubject, message: body, formats: ['pdf'], delivered, sentById: req.user.id },
  })
  if (delivered) {
    await markVersionSent(p, new Date())
    await prisma.document.update({ where: { id: document.id }, data: { status: 'sent', lastSentAt: new Date() } })
    if (!p.recipientEmail) await prisma.proposal.update({ where: { id }, data: { recipientEmail: to[0] } })
    await recordActivity(req.orgId, {
      type: 'email',
      subject: `Proposal ${p.number}${p.version > 1 ? ` v${p.version}` : ''} sent`,
      body: `${p.title} · ₹${money(num(p.value))} · to ${to.join(', ')}`,
      clientId: p.clientId,
      dealId: p.dealId,
      createdById: req.user.id,
    })
    logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'sent proposal', target: `${p.number} to ${to.join(', ')}` })
  }
  return {
    delivered,
    message: delivered
      ? `Sent to ${to.join(', ')}`
      : 'The email couldn’t be sent (email isn’t set up on the server). Copy the link or download the PDF, send it yourself, then mark it as sent.',
    proposal: await get(req, id),
  }
}

/** Sent some other way (WhatsApp, in person): starts tracking without an email. */
export const markSent = async (req, id) => {
  const p = await find(req, id)
  const today = await orgToday(req.orgId)
  assertSendable(p, today)
  if (p.versions[0].sentAt) throw new ApiError(409, 'This version is already marked as sent')
  await markVersionSent(p, new Date())
  return get(req, id)
}

/** The client answered outside the link (email, phone): record it here. */
export const recordOutcome = async (req, id, { outcome, name, reason }) => {
  const p = await find(req, id)
  if (!p.versions.some((v) => v.sentAt)) throw new ApiError(409, 'Send the proposal first')
  if (p.status === 'accepted' || p.status === 'declined') throw new ApiError(409, `This proposal was already ${p.status}`)
  return respond(p, { outcome, name: name ?? null, reason: reason ?? null, ip: null, viaLink: false, actorId: req.user.id }).then(() => get(req, id))
}

/** Accept / decline, from the link or recorded by a member. Updates the deal and tells the owner. */
const respond = async (p, { outcome, name, email, reason, ip, viaLink, actorId }) => {
  const sentVersion = p.versions.find((v) => v.sentAt)?.version ?? p.version
  await prisma.proposal.update({
    where: { id: p.id },
    data:
      outcome === 'accepted'
        ? { status: 'accepted', respondedAt: new Date(), acceptedName: name, acceptedEmail: email ?? null, acceptedIp: ip, acceptedVersion: sentVersion }
        : { status: 'declined', respondedAt: new Date(), declineReason: reason },
  })
  const how = viaLink ? 'online' : 'recorded by the team'
  await recordActivity(p.organizationId, {
    type: 'note',
    subject: `Proposal ${p.number} ${outcome}${viaLink ? ' online' : ''}`,
    body: outcome === 'accepted' ? `Accepted by ${name ?? '—'} (${how}), version ${sentVersion}` : `Declined (${how})${reason ? `: ${reason}` : ''}`,
    clientId: p.clientId,
    dealId: p.dealId,
    createdById: actorId ?? null,
  })
  postAppUpdate(p.organizationId, outcome === 'accepted' ? 'proposal_accepted' : 'proposal_declined', {
    title: outcome === 'accepted' ? 'Proposal accepted' : 'Proposal declined',
    text:
      outcome === 'accepted'
        ? `*${p.number} · ${p.title}* was accepted${name ? ` by ${name}` : ''}${Number(p.value) ? ` (${inr(p.value)})` : ''} 🎉`
        : `*${p.number} · ${p.title}* was declined${reason ? `: ${reason}` : ''}`,
    href: '/dashboard/proposals',
  })
  if (outcome === 'accepted') {
    const won = await dealAccepted(p.organizationId, p.dealId, actorId ?? p.ownerId)
    if (won?.clientId && !p.clientId) await prisma.proposal.update({ where: { id: p.id }, data: { clientId: won.clientId } })
  }
  if (viaLink) await notifyOwner(p, outcome, outcome === 'accepted' ? name : reason)
}

// ---------- Owner notifications ----------

const OWNER_TITLES = { viewed: 'Proposal opened', accepted: 'Proposal accepted 🎉', declined: 'Proposal declined', expired: 'Proposal expired' }

const notifyOwner = async (p, event, detail) => {
  // A "reminder" also creates a CRM follow-up, which has its own notification when due.
  if (OWNER_TITLES[event]) {
    notify(p.organizationId, [p.ownerId], {
      kind: 'business',
      title: OWNER_TITLES[event],
      body: [`${p.number} · ${p.title}`, p.client?.name ?? p.deal?.company, detail].filter(Boolean).join(' · '),
      href: '/dashboard/proposals',
    })
  }
  const owner = p.ownerId ? await prisma.user.findUnique({ where: { id: p.ownerId }, select: { email: true, isActive: true } }) : null
  if (!owner?.email || !owner.isActive) return false
  const org = await prisma.organization.findUnique({ where: { id: p.organizationId }, select: { name: true } })
  return sendMail({
    to: owner.email,
    ...proposalOwnerEmail({
      event,
      organizationName: org.name,
      proposal: { id: p.id, number: p.number, title: p.title, value: num(p.value), client: p.client?.name ?? p.deal?.company ?? 'The client' },
      detail,
    }),
  })
}

// ---------- The client's link ----------

const findByToken = async (token) => {
  const p = await prisma.proposal.findUnique({
    where: { token },
    include: {
      ...include,
      organization: { select: { name: true, address: true, phone: true, website: true } },
    },
  })
  // Nothing is shown before the first version is sent.
  if (!p || !p.versions.some((v) => v.sentAt)) throw new ApiError(404, 'This proposal link isn’t valid')
  return p
}

const latestSent = (p) => p.versions.find((v) => v.sentAt)

export const publicView = async (token, { record }) => {
  const p = await findByToken(token)
  const v = latestSent(p)
  const doc = await prisma.document.findUnique({ where: { id: v.documentId } })
  if (record) {
    const now = new Date()
    const first = !p.firstViewedAt
    await prisma.proposal.update({
      where: { id: p.id },
      data: {
        viewCount: { increment: 1 },
        lastViewedAt: now,
        ...(first ? { firstViewedAt: now } : {}),
        ...(p.status === 'sent' ? { status: 'viewed' } : {}),
      },
    })
    if (first) {
      notifyOwner(p, 'viewed').catch(() => {})
      recordActivity(p.organizationId, { type: 'note', subject: `Proposal ${p.number} opened by the client`, clientId: p.clientId, dealId: p.dealId }).catch(() => {})
    }
    if (p.status === 'sent') p.status = 'viewed'
  }
  const priced = priceItems(v.items)
  return {
    organization: p.organization,
    number: p.number,
    title: p.title,
    version: v.version,
    status: effectiveStatus(p, await orgToday(p.organizationId)),
    recipientName: p.recipientName,
    company: p.client?.name ?? p.deal?.company ?? null,
    validUntil: isoDate(p.validUntil),
    sentAt: v.sentAt,
    total: priced.total,
    acceptedName: p.status === 'accepted' ? p.acceptedName : null,
    respondedAt: p.respondedAt,
    document: { header: doc.header, content: doc.content, footer: doc.footer, page: doc.page },
  }
}

export const publicPdf = async (token) => {
  const p = await findByToken(token)
  const v = latestSent(p)
  const doc = await prisma.document.findUnique({ where: { id: v.documentId } })
  const file = await renderFile(doc, 'pdf')
  return { ...file, filename: `${p.number}${v.version > 1 ? `-v${v.version}` : ''}.pdf` }
}

const assertOpen = async (p) => {
  if (p.status === 'accepted') throw new ApiError(409, `This proposal was already accepted${p.acceptedName ? ` by ${p.acceptedName}` : ''}.`)
  if (p.status === 'declined') throw new ApiError(409, 'This proposal was declined. Ask for a revised proposal.')
  if (effectiveStatus(p, await orgToday(p.organizationId)) === 'expired') throw new ApiError(409, 'This proposal has expired. Ask for a revised proposal.')
  // A newer version is being prepared: the client answers what they were sent.
}

export const publicAccept = async (token, { name, email }, ip) => {
  const p = await findByToken(token)
  await assertOpen(p)
  await respond(p, { outcome: 'accepted', name, email, ip, viaLink: true, actorId: null })
  return publicView(token, { record: false })
}

export const publicDecline = async (token, { reason }) => {
  const p = await findByToken(token)
  await assertOpen(p)
  await respond(p, { outcome: 'declined', reason: reason ?? null, ip: null, viaLink: true, actorId: null })
  return publicView(token, { record: false })
}

// ---------- Content library ----------

const sectionOut = (s) => ({ id: s.id, title: s.title, content: s.content, createdBy: s.createdBy ?? null, updatedAt: s.updatedAt })

export const listSections = async (req) =>
  (
    await prisma.proposalSection.findMany({
      where: { organizationId: req.orgId },
      include: { createdBy: { select: { id: true, name: true } } },
      orderBy: { title: 'asc' },
    })
  ).map(sectionOut)

export const createSection = async (req, { title, content }) =>
  sectionOut(
    await prisma.proposalSection.create({
      data: { organizationId: req.orgId, title, content: sanitizeDocumentHtml(content), createdById: req.user.id },
    }),
  )

export const updateSection = async (req, id, data) => {
  const s = await prisma.proposalSection.findFirst({ where: { id, organizationId: req.orgId } })
  if (!s) throw new ApiError(404, 'Section not found')
  return sectionOut(
    await prisma.proposalSection.update({
      where: { id },
      data: { ...(data.title ? { title: data.title } : {}), ...(data.content !== undefined ? { content: sanitizeDocumentHtml(data.content) } : {}) },
    }),
  )
}

export const removeSection = async (req, id) => {
  const s = await prisma.proposalSection.findFirst({ where: { id, organizationId: req.orgId } })
  if (!s) throw new ApiError(404, 'Section not found')
  await prisma.proposalSection.delete({ where: { id } })
}

// ---------- Expiry & reminders (hourly job) ----------

export const runProposalJob = async (now = new Date()) => {
  let expired = 0
  let reminded = 0

  // The day ends at a different moment for each organization: fetch every one that could be over
  // (time zones run at most a day ahead of UTC), then go by the organization's own date.
  const maybeLapsed = await prisma.proposal.findMany({
    where: { status: { in: OPEN }, validUntil: { lt: new Date(now.getTime() + 86400000) } },
    include: { client: include.client, deal: include.deal, owner: include.owner, organization: { select: { timeZone: true } } },
  })
  const lapsed = maybeLapsed.filter((p) => isoDate(p.validUntil) < dayIn(p.organization.timeZone, now))
  for (const p of lapsed) {
    const { count } = await prisma.proposal.updateMany({ where: { id: p.id, status: { in: OPEN } }, data: { status: 'expired' } })
    if (!count) continue
    expired++
    await notifyOwner(p, 'expired')
  }

  const settingsByOrg = new Map((await prisma.proposalSettings.findMany()).map((s) => [s.organizationId, s]))
  const waiting = await prisma.proposal.findMany({
    where: { status: { in: OPEN }, reminderSentAt: null, sentAt: { not: null } },
    include: { client: include.client, deal: include.deal, owner: include.owner },
  })
  for (const p of waiting) {
    const days = settingsByOrg.get(p.organizationId)?.reminderDays ?? DEFAULT_SETTINGS.reminderDays
    if (!days || p.sentAt.getTime() > now.getTime() - days * 86400000) continue
    // Claim it first so two servers never remind twice.
    const { count } = await prisma.proposal.updateMany({ where: { id: p.id, reminderSentAt: null }, data: { reminderSentAt: now } })
    if (!count) continue
    await recordActivity(p.organizationId, {
      type: 'task',
      subject: `Follow up on proposal ${p.number}`,
      body: `${p.title} was sent ${days} day${days === 1 ? '' : 's'} ago${p.firstViewedAt ? ` and opened ${p.viewCount} time${p.viewCount === 1 ? '' : 's'}` : ' and hasn’t been opened'}.`,
      clientId: p.clientId,
      dealId: p.dealId,
      dueAt: now,
      assigneeId: p.ownerId,
    })
    // If the email fails, the follow-up task above still reminds them in the CRM.
    await notifyOwner(p, 'reminder', p.firstViewedAt ? `Opened ${p.viewCount} time${p.viewCount === 1 ? '' : 's'}, no answer` : 'Not opened yet')
    reminded++
  }
  return { expired, reminded }
}
