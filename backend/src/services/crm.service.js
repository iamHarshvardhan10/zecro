import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { inr, postAppUpdate } from './connectApp.js'
import { notify } from './notification.service.js'

// CRM: clients (with contacts), the deals pipeline (Lead rows), and activities / follow-ups.
//
//   deal: new → qualified → proposal → negotiation → won | lost
//   Marking a deal won makes its company a client (an existing client with the same name is reused)
//   and the page then offers to start a project for it (Project.dealId).
//
// Who can do what:
//   crm.view    sees the CRM
//   crm.manage  adds and changes clients, contacts, deals and activities
//   crm.all     sees and manages every client and deal; without it a member sees only the clients
//               they own (or own a deal for), the deals they own (or whose client they own), and the
//               activities on those or assigned to them. They also can't hand records to someone else.

const ALL = 'crm.all'
const num = (d) => (d == null ? 0 : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : iso)
const person = (u) => (u ? { id: u.id, name: u.name } : null)
const DAY_MS = 24 * 60 * 60 * 1000

export const STAGE_PROBABILITY = { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }
const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation']

// ---------- Visibility ----------

const seesAll = (req) => req.permissions.has(ALL)
export const clientScope = (req) => (seesAll(req) ? {} : { OR: [{ ownerId: req.user.id }, { leads: { some: { ownerId: req.user.id } } }] })
export const dealScope = (req) => (seesAll(req) ? {} : { OR: [{ ownerId: req.user.id }, { client: { ownerId: req.user.id } }] })
const activityScope = (req) =>
  seesAll(req)
    ? {}
    : {
        OR: [
          { assigneeId: req.user.id },
          { createdById: req.user.id },
          { client: clientScope(req) },
          { deal: dealScope(req) },
        ],
      }

/** The owner to save: anyone (an active member) with crm.all, otherwise always yourself. */
const ownerFor = async (req, requested, current) => {
  if (!seesAll(req)) return current === undefined ? req.user.id : current
  if (requested === undefined) return current === undefined ? req.user.id : current
  if (requested === null) return null
  const u = await prisma.user.findFirst({ where: { id: requested, organizationId: req.orgId, isActive: true } })
  if (!u) throw new ApiError(400, 'Choose an active member as the owner')
  return u.id
}

// ---------- Members (owner and assignee pickers) ----------

export const members = async (req) =>
  (
    await prisma.user.findMany({
      where: { organizationId: req.orgId, isActive: true },
      select: { id: true, name: true, profile: { select: { designation: true } } },
      orderBy: { name: 'asc' },
    })
  ).map((u) => ({ id: u.id, name: u.name, designation: u.profile?.designation ?? null }))

// ---------- Clients ----------

const clientFields = (c) => ({
  id: c.id,
  name: c.name,
  legalName: c.legalName,
  industry: c.industry,
  website: c.website,
  email: c.email,
  phone: c.phone,
  gstin: c.gstin,
  billingAddress: c.billingAddress,
  city: c.city,
  state: c.state,
  country: c.country,
  source: c.source,
  notes: c.notes,
  status: c.status,
  owner: person(c.owner),
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
})

const contactOut = (k) => ({ id: k.id, name: k.name, designation: k.designation, email: k.email, phone: k.phone, isPrimary: k.isPrimary, notes: k.notes })

export const listClients = async (req) => {
  const clients = await prisma.client.findMany({
    where: { organizationId: req.orgId, ...clientScope(req) },
    include: {
      owner: { select: { id: true, name: true } },
      contacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1 },
      leads: { select: { stage: true, value: true } },
      projects: { select: { status: true } },
      activities: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { name: 'asc' },
  })
  return clients.map((c) => ({
    ...clientFields(c),
    primaryContact: c.contacts[0] ? contactOut(c.contacts[0]) : null,
    wonValue: c.leads.filter((d) => d.stage === 'won').reduce((s, d) => s + num(d.value), 0),
    openValue: c.leads.filter((d) => OPEN_STAGES.includes(d.stage)).reduce((s, d) => s + num(d.value), 0),
    openDeals: c.leads.filter((d) => OPEN_STAGES.includes(d.stage)).length,
    projects: { total: c.projects.length, active: c.projects.filter((p) => p.status === 'active' || p.status === 'planning').length },
    lastActivityAt: c.activities[0]?.createdAt ?? null,
  }))
}

const findClient = async (req, id) => {
  const client = await prisma.client.findFirst({ where: { id, organizationId: req.orgId, ...clientScope(req) } })
  if (!client) throw new ApiError(404, 'Client not found')
  return client
}

export const getClient = async (req, id) => {
  await findClient(req, id)
  const c = await prisma.client.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true } },
      contacts: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
      leads: { where: dealScope(req), include: { owner: { select: { id: true, name: true } } }, orderBy: { updatedAt: 'desc' } },
      projects: {
        select: { id: true, name: true, status: true, progress: true, dueDate: true, lead: { select: { id: true, name: true } } },
        orderBy: { updatedAt: 'desc' },
      },
    },
  })
  return {
    ...clientFields(c),
    contacts: c.contacts.map(contactOut),
    deals: c.leads.map(dealOut),
    projects: c.projects.map((p) => ({ ...p, dueDate: isoDate(p.dueDate), lead: person(p.lead) })),
    stats: {
      wonValue: c.leads.filter((d) => d.stage === 'won').reduce((s, d) => s + num(d.value), 0),
      openValue: c.leads.filter((d) => OPEN_STAGES.includes(d.stage)).reduce((s, d) => s + num(d.value), 0),
    },
    activities: await listActivities(req, { clientId: id }),
  }
}

const sameName = async (req, name, exceptId) =>
  prisma.client.findFirst({
    where: { organizationId: req.orgId, name: { equals: name.trim(), mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true, name: true },
  })

export const createClient = async (req, { contact, ownerId, ...data }) => {
  const dup = await sameName(req, data.name)
  if (dup) throw new ApiError(409, `There’s already a client called ${dup.name}`)
  const client = await prisma.client.create({
    data: {
      ...data,
      organizationId: req.orgId,
      ownerId: await ownerFor(req, ownerId),
      ...(contact ? { contacts: { create: { ...contact, isPrimary: true } } } : {}),
    },
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'added the client', target: client.name })
  return getClient(req, client.id)
}

export const updateClient = async (req, id, { ownerId, ...data }) => {
  const current = await findClient(req, id)
  if (data.name) {
    const dup = await sameName(req, data.name, id)
    if (dup) throw new ApiError(409, `There’s already a client called ${dup.name}`)
  }
  await prisma.client.update({ where: { id }, data: { ...data, ownerId: await ownerFor(req, ownerId, current.ownerId) } })
  return getClient(req, id)
}

export const removeClient = async (req, id) => {
  const client = await findClient(req, id)
  const [projects, invoices] = await Promise.all([
    prisma.project.count({ where: { clientId: id } }),
    prisma.invoice.count({ where: { clientId: id } }),
  ])
  if (projects || invoices) {
    throw new ApiError(409, `${client.name} has ${projects ? `${projects} project${projects === 1 ? '' : 's'}` : 'invoices'}. Mark the client inactive instead.`)
  }
  await prisma.client.delete({ where: { id } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted the client', target: client.name })
}

// ---------- Contacts ----------

const primaryOnly = (clientId, keepId) =>
  prisma.clientContact.updateMany({ where: { clientId, id: { not: keepId } }, data: { isPrimary: false } })

export const addContact = async (req, clientId, data) => {
  await findClient(req, clientId)
  const first = (await prisma.clientContact.count({ where: { clientId } })) === 0
  const contact = await prisma.clientContact.create({ data: { ...data, clientId, isPrimary: first || !!data.isPrimary } })
  if (contact.isPrimary) await primaryOnly(clientId, contact.id)
  return getClient(req, clientId)
}

const findContact = async (req, id) => {
  const contact = await prisma.clientContact.findFirst({ where: { id, client: { organizationId: req.orgId, ...clientScope(req) } } })
  if (!contact) throw new ApiError(404, 'Contact not found')
  return contact
}

export const updateContact = async (req, id, data) => {
  const contact = await findContact(req, id)
  await prisma.clientContact.update({ where: { id }, data })
  if (data.isPrimary) await primaryOnly(contact.clientId, id)
  return getClient(req, contact.clientId)
}

export const removeContact = async (req, id) => {
  const contact = await findContact(req, id)
  await prisma.clientContact.delete({ where: { id } })
  if (contact.isPrimary) {
    const next = await prisma.clientContact.findFirst({ where: { clientId: contact.clientId }, orderBy: { createdAt: 'asc' } })
    if (next) await prisma.clientContact.update({ where: { id: next.id }, data: { isPrimary: true } })
  }
  return getClient(req, contact.clientId)
}

// ---------- Deals ----------

const dealInclude = {
  owner: { select: { id: true, name: true } },
  client: { select: { id: true, name: true } },
  projects: { select: { id: true, name: true } },
  activities: { where: { doneAt: null, dueAt: { not: null } }, select: { dueAt: true }, orderBy: { dueAt: 'asc' }, take: 1 },
}

const dealOut = (d) => ({
  id: d.id,
  title: d.title,
  company: d.client?.name ?? d.company,
  client: d.client ?? null,
  contact: d.contact,
  contactEmail: d.contactEmail,
  contactPhone: d.contactPhone,
  value: num(d.value),
  stage: d.stage,
  probability: d.probability,
  expectedClose: isoDate(d.expectedClose),
  overdueClose: OPEN_STAGES.includes(d.stage) && !!d.expectedClose && d.expectedClose.getTime() < Date.now() - DAY_MS,
  source: d.source,
  notes: d.notes,
  lostReason: d.lostReason,
  closedAt: d.closedAt,
  owner: person(d.owner),
  projects: d.projects ?? [],
  nextFollowUp: d.activities?.[0]?.dueAt ?? null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
})

export const listDeals = async (req, { closedDays }) => {
  const since = new Date(Date.now() - closedDays * DAY_MS)
  const deals = await prisma.lead.findMany({
    where: {
      organizationId: req.orgId,
      AND: [
        dealScope(req),
        // Open deals, plus those won or lost recently (older closed deals stay on their client).
        { OR: [{ stage: { in: OPEN_STAGES } }, { closedAt: { gte: since } }, { closedAt: null, updatedAt: { gte: since } }] },
      ],
    },
    include: dealInclude,
    orderBy: [{ expectedClose: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
  })
  return deals.map(dealOut)
}

const findDeal = async (req, id) => {
  const deal = await prisma.lead.findFirst({ where: { id, organizationId: req.orgId, ...dealScope(req) } })
  if (!deal) throw new ApiError(404, 'Deal not found')
  return deal
}

export const getDeal = async (req, id) => {
  await findDeal(req, id)
  const d = await prisma.lead.findUnique({ where: { id }, include: dealInclude })
  return { ...dealOut(d), activities: await listActivities(req, { dealId: id }) }
}

const checkClient = async (req, clientId) => {
  if (!clientId) return
  await findClient(req, clientId)
}

export const createDeal = async (req, { ownerId, ...data }) => {
  await checkClient(req, data.clientId)
  if (!data.clientId && !data.company) throw new ApiError(400, 'Choose a client or enter the prospect’s company')
  const stage = data.stage ?? 'new'
  const deal = await prisma.lead.create({
    data: {
      ...data,
      stage,
      probability: data.probability ?? STAGE_PROBABILITY[stage],
      expectedClose: toDbDate(data.expectedClose),
      closedAt: stage === 'won' || stage === 'lost' ? new Date() : null,
      organizationId: req.orgId,
      ownerId: await ownerFor(req, ownerId),
    },
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'added the deal', target: deal.title })
  if (stage === 'won') {
    announceWin(req, deal)
    return winDeal(req, deal.id)
  }
  return { deal: await getDeal(req, deal.id), clientCreated: false }
}

/**
 * Makes sure a won deal has a client: the existing client, one with the same name, or a new client
 * made from the prospect's company and contact.
 */
const winDeal = async (req, id) => {
  const deal = await prisma.lead.findUnique({ where: { id } })
  let clientCreated = false
  if (!deal.clientId) {
    const name = deal.company?.trim()
    if (!name) throw new ApiError(400, 'Enter the company (or choose the client) before marking the deal won')
    let client = await sameName(req, name)
    if (!client) {
      client = await prisma.client.create({
        data: {
          organizationId: req.orgId,
          name,
          source: deal.source,
          ownerId: deal.ownerId ?? req.user.id,
          ...(deal.contact
            ? { contacts: { create: { name: deal.contact, email: deal.contactEmail, phone: deal.contactPhone, isPrimary: true } } }
            : {}),
        },
      })
      clientCreated = true
      logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'won a new client:', target: name })
    }
    await prisma.lead.update({ where: { id }, data: { clientId: client.id } })
  }
  return { deal: await getDeal(req, id), clientCreated }
}

export const updateDeal = async (req, id, { ownerId, ...data }) => {
  const current = await findDeal(req, id)
  await checkClient(req, data.clientId)
  const stageChanged = data.stage && data.stage !== current.stage
  // Checked before saving, so a deal is never left "won" without a client.
  if (stageChanged && data.stage === 'won') {
    const clientId = data.clientId !== undefined ? data.clientId : current.clientId
    const company = data.company !== undefined ? data.company : current.company
    if (!clientId && !company?.trim()) throw new ApiError(400, 'Enter the company (or choose the client) before marking the deal won')
  }
  const closing = stageChanged && (data.stage === 'won' || data.stage === 'lost')
  const reopening = stageChanged && OPEN_STAGES.includes(data.stage) && !OPEN_STAGES.includes(current.stage)
  await prisma.lead.update({
    where: { id },
    data: {
      ...data,
      ...(data.expectedClose !== undefined ? { expectedClose: toDbDate(data.expectedClose) } : {}),
      // A new stage brings its usual probability unless one was given.
      ...(stageChanged && data.probability === undefined ? { probability: STAGE_PROBABILITY[data.stage] } : {}),
      ...(closing ? { closedAt: new Date() } : {}),
      ...(reopening ? { closedAt: null, lostReason: null } : {}),
      ...(stageChanged && data.stage === 'won' ? { lostReason: null } : {}),
      ownerId: await ownerFor(req, ownerId, current.ownerId),
    },
  })
  if (stageChanged) {
    logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `moved the deal to ${data.stage}:`, target: current.title })
  }
  if (stageChanged && data.stage === 'won') {
    announceWin(req, { ...current, ...data })
    return winDeal(req, id)
  }
  return { deal: await getDeal(req, id), clientCreated: false }
}

/** Zecroo Connect app update for a won deal. */
const announceWin = (req, deal) =>
  postAppUpdate(req.orgId, 'deal_won', {
    title: 'Deal won',
    text: `${req.user.name} won *${deal.title}*${Number(deal.value) ? ` (${inr(deal.value)})` : ''} 🎉`,
    href: '/dashboard/crm',
  })

export const removeDeal = async (req, id) => {
  const deal = await findDeal(req, id)
  await prisma.lead.delete({ where: { id } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted the deal', target: deal.title })
}

// ---------- Used by other modules (proposals) ----------
// These act for the organization rather than a signed-in member (e.g. a client accepting a proposal
// online), so they don't apply the crm.all visibility rules.

const systemReq = (organizationId, userId) => ({ orgId: organizationId, user: { id: userId ?? null }, permissions: new Set([ALL]) })

/** A proposal went out: a deal still at new / qualified moves to "proposal". */
export const dealProposalSent = async (organizationId, dealId) => {
  if (!dealId) return
  await prisma.lead.updateMany({
    where: { id: dealId, organizationId, stage: { in: ['new', 'qualified'] } },
    data: { stage: 'proposal', probability: STAGE_PROBABILITY.proposal },
  })
}

/** A proposal was accepted: the deal is won and gets its client. Returns { clientCreated } or null. */
export const dealAccepted = async (organizationId, dealId, userId) => {
  if (!dealId) return null
  const deal = await prisma.lead.findFirst({ where: { id: dealId, organizationId } })
  if (!deal) return null
  if (deal.stage !== 'won') {
    await prisma.lead.update({ where: { id: dealId }, data: { stage: 'won', probability: 100, closedAt: new Date(), lostReason: null } })
  }
  if (!deal.clientId && !deal.company?.trim()) return null
  const { clientCreated, deal: won } = await winDeal(systemReq(organizationId, userId ?? deal.ownerId), dealId)
  return { clientCreated, clientId: won.client?.id ?? null }
}

/**
 * Clients this member can pick for a meeting (Zecroo Meet), with their contacts to invite and open
 * deals, following the same visibility rules as the CRM (only their own without crm.all).
 */
export const meetingClients = (req) =>
  prisma.client.findMany({
    where: { organizationId: req.orgId, status: { not: 'churned' }, ...clientScope(req) },
    select: {
      id: true,
      name: true,
      contacts: { select: { id: true, name: true, email: true, designation: true }, orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
      leads: { where: { stage: { in: OPEN_STAGES }, ...dealScope(req) }, select: { id: true, title: true }, orderBy: { updatedAt: 'desc' } },
    },
    orderBy: { name: 'asc' },
  })

/** Whether this member may link a meeting to the client (and deal). */
export const canSeeClient = async (req, clientId, dealId) => {
  if (!req.permissions.has('crm.view')) return false
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId: req.orgId, ...clientScope(req) }, select: { id: true } })
  if (!client) return false
  if (!dealId) return true
  return !!(await prisma.lead.findFirst({ where: { id: dealId, organizationId: req.orgId, clientId, ...dealScope(req) }, select: { id: true } }))
}

/** Adds an activity (or a follow-up, with dueAt) on a client / deal. */
export const recordActivity = async (organizationId, { type, subject, body, clientId, dealId, dueAt, assigneeId, createdById }) =>
  prisma.crmActivity.create({
    data: {
      organizationId,
      type,
      subject: subject.slice(0, 200),
      body: body ?? null,
      clientId: clientId ?? null,
      dealId: dealId ?? null,
      dueAt: dueAt ?? null,
      doneAt: dueAt ? null : new Date(),
      assigneeId: dueAt ? (assigneeId ?? null) : null,
      createdById: createdById ?? null,
    },
  })

// ---------- Activities & follow-ups ----------

const activityInclude = {
  client: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
  assignee: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
}

const activityOut = (a) => ({
  id: a.id,
  type: a.type,
  subject: a.subject,
  body: a.body,
  client: a.client,
  deal: a.deal,
  dueAt: a.dueAt,
  doneAt: a.doneAt,
  overdue: !a.doneAt && !!a.dueAt && a.dueAt.getTime() < Date.now(),
  assignee: person(a.assignee),
  createdBy: person(a.createdBy),
  createdAt: a.createdAt,
})

/** Activities on a client or deal (newest first), or follow-ups (open, soonest first). */
export const listActivities = async (req, { clientId, dealId, followUps, mine }) => {
  const rows = await prisma.crmActivity.findMany({
    where: {
      organizationId: req.orgId,
      // Scope and the client filter are both ORs, so they're combined, never merged.
      AND: [activityScope(req), clientId ? { OR: [{ clientId }, { deal: { clientId } }] } : {}],
      ...(dealId ? { dealId } : {}),
      ...(followUps ? { doneAt: null, dueAt: { not: null } } : {}),
      ...(mine ? { assigneeId: req.user.id } : {}),
    },
    include: activityInclude,
    orderBy: followUps ? { dueAt: 'asc' } : { createdAt: 'desc' },
    take: 200,
  })
  return rows.map(activityOut)
}

const notifyFollowUp = (req, a) =>
  notify(req.orgId, [a.assigneeId], {
    kind: 'task',
    title: `New follow-up: ${a.subject}`,
    body: [`From ${req.user.name}`, a.client?.name ?? a.deal?.title].filter(Boolean).join(' · '),
    href: '/dashboard/crm',
    except: req.user.id,
  })

export const createActivity = async (req, data) => {
  if (!data.clientId && !data.dealId) throw new ApiError(400, 'Log it against a client or a deal')
  if (data.clientId) await findClient(req, data.clientId)
  let clientId = data.clientId ?? null
  if (data.dealId) clientId = clientId ?? (await findDeal(req, data.dealId)).clientId
  if (data.assigneeId) {
    const u = await prisma.user.findFirst({ where: { id: data.assigneeId, organizationId: req.orgId, isActive: true } })
    if (!u) throw new ApiError(400, 'Choose an active member')
  }
  const followUp = !!data.dueAt
  const a = await prisma.crmActivity.create({
    data: {
      organizationId: req.orgId,
      type: data.type,
      subject: data.subject,
      body: data.body ?? null,
      clientId,
      dealId: data.dealId ?? null,
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      // Something logged has happened; a follow-up is done later.
      doneAt: followUp ? null : new Date(),
      assigneeId: followUp ? (data.assigneeId ?? req.user.id) : null,
      createdById: req.user.id,
    },
    include: activityInclude,
  })
  if (followUp) notifyFollowUp(req, a)
  return activityOut(a)
}

const findActivity = async (req, id) => {
  const a = await prisma.crmActivity.findFirst({ where: { id, organizationId: req.orgId, ...activityScope(req) } })
  if (!a) throw new ApiError(404, 'Activity not found')
  return a
}

export const updateActivity = async (req, id, data) => {
  const before = await findActivity(req, id)
  const a = await prisma.crmActivity.update({
    where: { id },
    data: {
      ...(data.subject !== undefined ? { subject: data.subject } : {}),
      ...(data.body !== undefined ? { body: data.body } : {}),
      ...(data.dueAt !== undefined ? { dueAt: data.dueAt ? new Date(data.dueAt) : null } : {}),
      ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId } : {}),
      ...(data.done !== undefined ? { doneAt: data.done ? new Date() : null } : {}),
    },
    include: activityInclude,
  })
  if (data.assigneeId && data.assigneeId !== before.assigneeId && a.dueAt && !a.doneAt) notifyFollowUp(req, a)
  return activityOut(a)
}

export const removeActivity = async (req, id) => {
  await findActivity(req, id)
  await prisma.crmActivity.delete({ where: { id } })
}

// ---------- Overview ----------

export const overview = async (req) => {
  const since90 = new Date(Date.now() - 90 * DAY_MS)
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1))
  const [clients, open, closed, followUps] = await Promise.all([
    prisma.client.groupBy({ by: ['status'], where: { organizationId: req.orgId, ...clientScope(req) }, _count: true }),
    prisma.lead.findMany({ where: { organizationId: req.orgId, ...dealScope(req), stage: { in: OPEN_STAGES } }, select: { value: true, probability: true } }),
    prisma.lead.findMany({
      where: { organizationId: req.orgId, ...dealScope(req), stage: { in: ['won', 'lost'] }, closedAt: { gte: since90 } },
      select: { stage: true, value: true, closedAt: true },
    }),
    prisma.crmActivity.findMany({
      where: { organizationId: req.orgId, assigneeId: req.user.id, doneAt: null, dueAt: { not: null } },
      select: { dueAt: true },
    }),
  ])
  const won = closed.filter((d) => d.stage === 'won')
  const endOfToday = new Date()
  endOfToday.setHours(23, 59, 59, 999)
  return {
    activeClients: clients.find((c) => c.status === 'active')?._count ?? 0,
    openDeals: open.length,
    pipelineValue: open.reduce((s, d) => s + num(d.value), 0),
    weightedValue: Math.round(open.reduce((s, d) => s + (num(d.value) * d.probability) / 100, 0)),
    wonThisMonth: won.filter((d) => d.closedAt >= monthStart).reduce((s, d) => s + num(d.value), 0),
    winRate: closed.length ? Math.round((won.length / closed.length) * 100) : null,
    myFollowUps: { due: followUps.filter((f) => f.dueAt <= endOfToday).length, total: followUps.length },
    seesAll: seesAll(req),
  }
}
