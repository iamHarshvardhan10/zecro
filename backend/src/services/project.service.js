import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { orgToday } from './hr.service.js'

// Projects.
//
// Everyone with projects.view sees every project in the organization; the page groups them by
// department (Design, Development, Digital…). projects.manage adds, edits and deletes them.
//
// Budget figures (budget / spent) stay in the database for a later Finance view but are never
// returned here, so they can't show up on the Projects page.
//
// A project belongs to a CRM client (clientId). The dialog picks an existing client or types a new
// name, which adds the client to the CRM. A project started from a won deal keeps the link (dealId)
// and takes the deal's value as its budget.

const MANAGE = 'projects.manage'

const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null)
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const person = (u) => (u ? { id: u.id, name: u.name } : null)

const include = {
  lead: { select: { id: true, name: true } },
  team: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
  client: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
}

const serialize = (p, today, tasks = { total: 0, done: 0 }) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  department: p.department,
  client: p.client ? { id: p.client.id, name: p.client.name } : null,
  deal: p.deal ? { id: p.deal.id, title: p.deal.title } : null,
  lead: person(p.lead),
  team: p.team.map(person),
  status: p.status,
  progress: p.progress,
  startDate: isoDate(p.startDate),
  dueDate: isoDate(p.dueDate),
  accent: p.accent,
  isOverdue: !!p.dueDate && p.status !== 'completed' && isoDate(p.dueDate) < today,
  tasks,
  updatedAt: p.updatedAt,
})

/** Linked tasks per project: { total, done }. */
const taskCounts = async (organizationId, projectIds) => {
  if (!projectIds.length) return new Map()
  const rows = await prisma.task.groupBy({
    by: ['projectId', 'status'],
    where: { organizationId, projectId: { in: projectIds } },
    _count: { _all: true },
  })
  const result = new Map()
  for (const r of rows) {
    const c = result.get(r.projectId) ?? { total: 0, done: 0 }
    c.total += r._count._all
    if (r.status === 'done') c.done += r._count._all
    result.set(r.projectId, c)
  }
  return result
}

const distinct = (values) =>
  [...new Map(values.filter(Boolean).map((v) => [v.trim().toLowerCase(), v.trim()])).values()].sort((a, b) =>
    a.localeCompare(b),
  )

/** Department suggestions: what projects already use, plus members' departments. */
const suggestions = async (organizationId) => {
  const [projects, profiles] = await Promise.all([
    prisma.project.findMany({ where: { organizationId }, select: { department: true } }),
    prisma.memberProfile.findMany({ where: { organizationId, department: { not: null } }, select: { department: true } }),
  ])
  return { departments: distinct([...projects.map((p) => p.department), ...profiles.map((p) => p.department)]) }
}

/** All projects, newest activity first, with the department suggestions. */
export const list = async (req) => {
  const [today, projects, hints] = await Promise.all([
    orgToday(req.orgId),
    prisma.project.findMany({ where: { organizationId: req.orgId }, include, orderBy: { updatedAt: 'desc' } }),
    suggestions(req.orgId),
  ])
  const counts = await taskCounts(
    req.orgId,
    projects.map((p) => p.id),
  )
  return {
    projects: projects.map((p) => serialize(p, today, counts.get(p.id))),
    ...hints,
    canManage: req.permissions.has(MANAGE),
  }
}

/** Clients to choose from in the project dialog (projects.manage): every client, whoever owns it. */
export const clients = async (req) =>
  prisma.client.findMany({
    where: { organizationId: req.orgId },
    select: { id: true, name: true, status: true },
    orderBy: { name: 'asc' },
  })

/** The client to save: the chosen one, or a new CRM client for a typed name (reusing a same-named one). */
const resolveClient = async (req, input) => {
  if (input.clientId) {
    const c = await prisma.client.findFirst({ where: { id: input.clientId, organizationId: req.orgId }, select: { id: true } })
    if (!c) throw new ApiError(400, 'That client no longer exists')
    return c.id
  }
  const name = input.newClientName?.trim()
  if (!name) return null
  const existing = await prisma.client.findFirst({
    where: { organizationId: req.orgId, name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  })
  if (existing) return existing.id
  const created = await prisma.client.create({ data: { organizationId: req.orgId, name, ownerId: req.user.id } })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'added the client', target: name })
  return created.id
}

/** Active members who can lead or join a project (projects.manage). */
export const members = async (req) => {
  const users = await prisma.user.findMany({
    where: { organizationId: req.orgId, isActive: true },
    select: { id: true, name: true, profile: { select: { designation: true, department: true } } },
    orderBy: { name: 'asc' },
  })
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    designation: u.profile?.designation ?? null,
    department: u.profile?.department ?? null,
  }))
}

// "design" is saved as "Design" when that spelling is already in use, so groups don't split.
const matchExisting = (value, existing) =>
  value ? (existing.find((e) => e.toLowerCase() === value.toLowerCase()) ?? value) : null

const toData = async (req, input) => {
  const people = [...new Set([...(input.teamIds ?? []), ...(input.leadId ? [input.leadId] : [])])]
  if (people.length) {
    const found = await prisma.user.count({ where: { id: { in: people }, organizationId: req.orgId, isActive: true } })
    if (found !== people.length) throw new ApiError(400, 'The lead and team must be active members of your organization')
  }
  const hints = await suggestions(req.orgId)
  return {
    name: input.name,
    description: input.description ?? null,
    department: matchExisting(input.department, hints.departments),
    clientId: await resolveClient(req, input),
    leadId: input.leadId ?? null,
    status: input.status,
    // A completed project is 100% done.
    progress: input.status === 'completed' ? 100 : input.progress,
    startDate: toDbDate(input.startDate),
    dueDate: toDbDate(input.dueDate),
    accent: input.accent,
    // The lead is always on the team.
    teamIds: people,
  }
}

const findProject = async (req, id) => {
  const project = await prisma.project.findFirst({ where: { id, organizationId: req.orgId }, include })
  if (!project) throw new ApiError(404, 'Project not found')
  return project
}

const withCounts = async (req, project) => {
  const [today, counts] = await Promise.all([orgToday(req.orgId), taskCounts(req.orgId, [project.id])])
  return serialize(project, today, counts.get(project.id))
}

export const create = async (req, input) => {
  const { teamIds, ...data } = await toData(req, input)
  if (input.dealId) {
    const deal = await prisma.lead.findFirst({ where: { id: input.dealId, organizationId: req.orgId } })
    if (!deal) throw new ApiError(400, 'That deal no longer exists')
    data.dealId = deal.id
    data.budget = deal.value
    data.clientId = data.clientId ?? deal.clientId
  }
  const project = await prisma.project.create({
    data: { ...data, organizationId: req.orgId, team: { connect: teamIds.map((id) => ({ id })) } },
    include,
  })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created the project', target: project.name })
  return withCounts(req, project)
}

export const update = async (req, id, input) => {
  const before = await findProject(req, id)
  const { teamIds, ...data } = await toData(req, input)
  const project = await prisma.project.update({
    where: { id },
    data: { ...data, team: { set: teamIds.map((uid) => ({ id: uid })) } },
    include,
  })
  if (before.status !== project.status) {
    await logActivity({
      organizationId: req.orgId,
      actorId: req.user.id,
      action: `moved the project to ${project.status.replace('_', ' ')}:`,
      target: project.name,
    })
  }
  return withCounts(req, project)
}

export const remove = async (req, id) => {
  const project = await findProject(req, id)
  // Linked tasks stay; they just lose the project link (onDelete: SetNull).
  await prisma.project.delete({ where: { id } })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted the project', target: project.name })
}
