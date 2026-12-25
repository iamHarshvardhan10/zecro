import prisma from '../libs/prisma.js'
import { isMailConfigured, sendMail } from '../mail/mailer.js'
import { documentEmail } from '../mail/templates/document.js'
import ApiError from '../utils/ApiError.js'
import { DEFAULT_PAGE, sanitizeDocumentHtml } from '../utils/documentHtml.js'
import { slugify } from '../utils/slugify.js'
import { logActivity } from './activity.service.js'
import { renderDocx, renderPdf } from './documentRender.service.js'

// Documents: an organization designs its own templates (proposal, salary slip, offer letter…) in a
// Word-like editor, creates documents from them (or from an imported Word file, or a blank page),
// downloads them as PDF / Word and emails them to clients with both files attached.
//
// Who can do what:
//   documents.view     opens and downloads documents and templates
//   documents.manage   designs templates; creates, imports, edits, duplicates and deletes documents
//   documents.send     emails documents
//
// The HTML (body, header, footer) is sanitized on every save; see src/utils/documentHtml.js.

const person = (u) => (u ? { id: u.id, name: u.name } : null)
const pageOf = (p) => ({ ...DEFAULT_PAGE, ...(p ?? {}), margins: { ...DEFAULT_PAGE.margins, ...(p?.margins ?? {}) } })

/** Only what was sent, with the HTML cleaned. */
const cleanBody = (data) => {
  const out = {}
  for (const key of ['name', 'title', 'description', 'category', 'fields']) if (data[key] !== undefined) out[key] = data[key]
  for (const key of ['content', 'header', 'footer']) if (data[key] !== undefined) out[key] = sanitizeDocumentHtml(data[key])
  if (data.page !== undefined) out.page = pageOf(data.page)
  return out
}

// ---------- Templates ----------

const templateSummary = (t) => ({
  id: t.id,
  name: t.name,
  description: t.description,
  category: t.category,
  fieldCount: Array.isArray(t.fields) ? t.fields.length : 0,
  documentCount: t._count?.documents ?? 0,
  createdBy: person(t.createdBy),
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
})

const templateDetail = (t) => ({
  ...templateSummary(t),
  content: t.content,
  header: t.header,
  footer: t.footer,
  page: pageOf(t.page),
  fields: t.fields ?? [],
})

const summarySelect = {
  id: true,
  name: true,
  description: true,
  category: true,
  fields: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
  _count: { select: { documents: true } },
}

const findTemplate = async (req, id) => {
  const template = await prisma.documentTemplate.findFirst({
    where: { id, organizationId: req.orgId },
    include: { createdBy: { select: { id: true, name: true } }, _count: { select: { documents: true } } },
  })
  if (!template) throw new ApiError(404, 'Template not found')
  return template
}

export const listTemplates = async (req, { category }) => {
  const templates = await prisma.documentTemplate.findMany({
    where: { organizationId: req.orgId, ...(category ? { category } : {}) },
    select: summarySelect,
    orderBy: { updatedAt: 'desc' },
  })
  return templates.map(templateSummary)
}

export const getTemplate = async (req, id) => templateDetail(await findTemplate(req, id))

export const createTemplate = async (req, data) => {
  const template = await prisma.documentTemplate.create({
    data: { ...cleanBody(data), page: pageOf(data.page), organizationId: req.orgId, createdById: req.user.id },
    include: { createdBy: { select: { id: true, name: true } }, _count: { select: { documents: true } } },
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created a document template', target: template.name })
  return templateDetail(template)
}

export const updateTemplate = async (req, id, data) => {
  await findTemplate(req, id)
  const template = await prisma.documentTemplate.update({
    where: { id },
    data: cleanBody(data),
    include: { createdBy: { select: { id: true, name: true } }, _count: { select: { documents: true } } },
  })
  return templateDetail(template)
}

export const duplicateTemplate = async (req, id) => {
  const source = await findTemplate(req, id)
  return createTemplate(req, {
    name: `${source.name} (copy)`.slice(0, 150),
    description: source.description,
    category: source.category,
    content: source.content,
    header: source.header,
    footer: source.footer,
    page: source.page,
    fields: source.fields,
  })
}

export const removeTemplate = async (req, id) => {
  const template = await findTemplate(req, id)
  // Documents made from it keep their own copy of the content.
  await prisma.documentTemplate.delete({ where: { id } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted a document template', target: template.name })
}

// ---------- Documents ----------

const emailRecord = (e) => ({
  id: e.id,
  to: e.to,
  cc: e.cc,
  subject: e.subject,
  formats: e.formats,
  delivered: e.delivered,
  sentBy: person(e.sentBy),
  createdAt: e.createdAt,
})

const documentSummary = (d) => ({
  id: d.id,
  title: d.title,
  category: d.category,
  status: d.status,
  template: d.template ? { id: d.template.id, name: d.template.name } : null,
  createdBy: person(d.createdBy),
  lastSentAt: d.lastSentAt,
  emailCount: d._count?.emails ?? 0,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
})

const documentDetail = (d) => ({
  ...documentSummary(d),
  content: d.content,
  header: d.header,
  footer: d.footer,
  page: pageOf(d.page),
  fields: d.fields ?? [],
  emails: (d.emails ?? []).map(emailRecord),
})

const documentInclude = {
  template: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  _count: { select: { emails: true } },
}

// Salary slips are documents too, but only payroll.view may see them here (members see their own
// under Payroll → My payslips).
export const visibleTo = (req) => (req.permissions.has('payroll.view') ? {} : { payslip: { is: null } })

const findDocument = async (req, id, { withEmails = false } = {}) => {
  const doc = await prisma.document.findFirst({
    where: { id, organizationId: req.orgId, ...visibleTo(req) },
    include: {
      ...documentInclude,
      ...(withEmails
        ? { emails: { include: { sentBy: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 25 } }
        : {}),
    },
  })
  if (!doc) throw new ApiError(404, 'Document not found')
  return doc
}

export const listDocuments = async (req, { category }) => {
  const docs = await prisma.document.findMany({
    where: { organizationId: req.orgId, ...visibleTo(req), ...(category ? { category } : {}) },
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      lastSentAt: true,
      createdAt: true,
      updatedAt: true,
      ...documentInclude,
    },
    orderBy: { updatedAt: 'desc' },
  })
  return docs.map(documentSummary)
}

export const getDocument = async (req, id) => documentDetail(await findDocument(req, id, { withEmails: true }))

export const createDocument = async (req, data) => {
  if (data.templateId) await findTemplate(req, data.templateId)
  const doc = await prisma.document.create({
    data: {
      ...cleanBody(data),
      page: pageOf(data.page),
      templateId: data.templateId ?? null,
      organizationId: req.orgId,
      createdById: req.user.id,
    },
    include: documentInclude,
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created a document', target: doc.title })
  return documentDetail(doc)
}

export const updateDocument = async (req, id, data) => {
  await findDocument(req, id)
  const doc = await prisma.document.update({ where: { id }, data: cleanBody(data), include: documentInclude })
  return documentDetail({ ...doc, emails: undefined })
}

export const duplicateDocument = async (req, id) => {
  const source = await findDocument(req, id)
  return createDocument(req, {
    title: `${source.title} (copy)`.slice(0, 150),
    templateId: source.templateId,
    category: source.category,
    content: source.content,
    header: source.header,
    footer: source.footer,
    page: source.page,
    fields: source.fields,
  })
}

export const removeDocument = async (req, id) => {
  const doc = await findDocument(req, id)
  // A proposal's version is deleted with the proposal, from the Proposals page.
  const version = await prisma.proposalVersion.findUnique({ where: { documentId: id }, include: { proposal: { select: { number: true } } } })
  if (version) throw new ApiError(409, `This is version ${version.version} of proposal ${version.proposal.number}. Delete it from Proposals.`)
  await prisma.document.delete({ where: { id } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted a document', target: doc.title })
}

// ---------- Files ----------

const fileBase = (title) => slugify(title).replace(/^org$/, 'document')

const FORMATS = {
  pdf: { render: renderPdf, contentType: 'application/pdf' },
  docx: { render: renderDocx, contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
}

export const renderFile = async (source, format) => {
  const { render, contentType } = FORMATS[format]
  const title = source.title ?? source.name
  const content = await render({ ...source, title, page: pageOf(source.page) })
  return { filename: `${fileBase(title)}.${format}`, content, contentType }
}

/** A document, or a template (shown with its fields unfilled), as PDF or DOCX. */
export const exportFile = async (req, kind, id, format) => {
  const source = kind === 'template' ? await findTemplate(req, id) : await findDocument(req, id)
  return renderFile(source, format)
}

// ---------- Email ----------

export const send = async (req, id, { to, cc, subject, message, formats }) => {
  const doc = await findDocument(req, id)
  const attachments = await Promise.all(formats.map((format) => renderFile(doc, format)))

  const { html, text } = documentEmail({
    organizationName: req.org.name,
    senderName: req.user.name,
    senderEmail: req.user.email,
    title: doc.title,
    message,
    filenames: attachments.map((a) => a.filename),
  })
  const delivered = await sendMail({
    to: to.join(', '),
    cc,
    subject,
    html,
    text,
    fromName: req.org.name,
    replyTo: { name: req.user.name, address: req.user.email },
    attachments,
  })

  const [email] = await prisma.$transaction([
    prisma.documentEmail.create({
      data: {
        organizationId: req.orgId,
        documentId: doc.id,
        to,
        cc,
        subject,
        message,
        formats,
        delivered,
        sentById: req.user.id,
      },
      include: { sentBy: { select: { id: true, name: true } } },
    }),
    ...(delivered
      ? [prisma.document.update({ where: { id: doc.id }, data: { status: 'sent', lastSentAt: new Date() } })]
      : []),
  ])
  if (delivered) {
    logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'emailed a document', target: `${doc.title} → ${to.join(', ')}` })
  }

  return {
    delivered,
    email: emailRecord(email),
    message: delivered
      ? `Sent to ${to.join(', ')}`
      : isMailConfigured
        ? 'The email could not be sent. Check the SMTP settings and try again.'
        : 'Email is not set up on the server (SMTP), so nothing was sent.',
  }
}
