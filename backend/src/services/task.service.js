import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { notify } from './notification.service.js'

// Daily tasks. Each task is planned for one day (dueDate) and belongs to one employee (assignee).
//
// Who can do what:
//   tasks.view    see your own tasks and everyone else's (the Team tasks panel)
//   tasks.manage  create tasks for anyone, edit and delete any task
//   the assignee  can always edit, move and delete their own tasks, and add tasks for themselves
//
// Carry-forward: a task that isn't done moves on to the current day by itself, keeping its status
// (a Backlog task lands in the next day's Backlog). plannedDate remembers the day it was first
// planned for, so:
//   - the task shows on every day from plannedDate to dueDate; on the earlier days it is marked
//     "carried to the next day" and is read-only, which keeps each day's history
//   - pendingDays says how long it has been open ("pending for 3 days, since Dec 13")
// The move happens the first time anyone opens the current day's tasks, so it needs no scheduler.

const MANAGE = 'tasks.manage'
const DAY_MS = 24 * 60 * 60 * 1000

const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const toIsoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY_MS)
const personRef = (u) => (u ? { id: u.id, name: u.name } : null)

// Board order: most urgent first, then oldest first.
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 }
const byPriority = (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.createdAt - b.createdAt

const include = { assignee: true, createdBy: true }

const canEdit = (req, task) => req.permissions.has(MANAGE) || task.assigneeId === req.user.id

/**
 * A task as seen on one day (viewDate, a DB date). Leave viewDate out to view it on its own day.
 *   pendingDays          days since it was first planned, as of the viewed day (0 = planned for that day)
 *   carriedForwardTo     set when the viewed day is before the task's current day: it wasn't finished
 *                        that day and moved on. Such entries are history, so they can't be edited.
 */
const serialize = (req, t, viewDate = t.dueDate) => {
  const planned = t.plannedDate ?? t.dueDate
  const carried = t.dueDate && viewDate && t.dueDate > viewDate
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    date: toIsoDate(t.dueDate),
    plannedDate: toIsoDate(planned),
    pendingDays: planned && viewDate ? Math.max(0, daysBetween(planned, viewDate)) : 0,
    carriedForwardTo: carried ? toIsoDate(t.dueDate) : null,
    status: t.status,
    priority: t.priority,
    tags: t.tags,
    assignee: personRef(t.assignee),
    createdBy: personRef(t.createdBy),
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    canEdit: !carried && canEdit(req, t),
  }
}

// Moves every unfinished task from earlier days onto `day` (keeping status and plannedDate).
// Only for the real current day, give or take a day for time zones, so a browser with a wrong
// clock can't push work into the future.
const carryForward = async (organizationId, day) => {
  const serverToday = toDbDate(new Date().toISOString().slice(0, 10))
  if (Math.abs(daysBetween(serverToday, day)) > 1) return
  await prisma.task.updateMany({
    where: { organizationId, dueDate: { lt: day }, status: { not: 'done' } },
    data: { dueDate: day },
  })
}

// Active members, A to Z, with their designation for the team panel.
const activeMembers = (organizationId) =>
  prisma.user.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, name: true, profile: { select: { designation: true } } },
    orderBy: { name: 'asc' },
  })

export const listMembers = async (organizationId) =>
  (await activeMembers(organizationId)).map((m) => ({ id: m.id, name: m.name }))

/**
 * One day of tasks:
 *   mine         the signed-in member's tasks for the day
 *   team         every other active member with their tasks for the day
 * A day's tasks are those planned for it plus those still open on it (carried from earlier days).
 * isToday: the page is showing the current day, so first carry unfinished work forward to it.
 */
export const getDay = async (req, date, { isToday }) => {
  const { orgId, user } = req
  const day = toDbDate(date)
  if (isToday) await carryForward(orgId, day)

  const [tasks, members] = await Promise.all([
    prisma.task.findMany({
      where: { organizationId: orgId, dueDate: { gte: day }, plannedDate: { lte: day } },
      include,
    }),
    activeMembers(orgId),
  ])

  const byAssignee = new Map()
  for (const task of tasks.sort(byPriority)) {
    const key = task.assigneeId ?? 'unassigned'
    if (!byAssignee.has(key)) byAssignee.set(key, [])
    byAssignee.get(key).push(serialize(req, task, day))
  }

  const team = members
    .filter((m) => m.id !== user.id)
    .map((m) => ({
      member: { id: m.id, name: m.name, designation: m.profile?.designation ?? null },
      tasks: byAssignee.get(m.id) ?? [],
    }))

  return {
    date,
    mine: byAssignee.get(user.id) ?? [],
    team,
    // Tasks whose assignee left or was removed, so they don't silently disappear.
    unassigned: byAssignee.get('unassigned') ?? [],
    canManage: req.permissions.has(MANAGE),
  }
}

// Tells the assignee about a task someone else gave them.
const notifyAssigned = (req, task) =>
  notify(req.orgId, [task.assigneeId], {
    kind: 'task',
    title: `New task: ${task.title}`,
    body: `From ${req.user.name} · ${task.priority} priority`,
    href: '/dashboard/tasks',
    except: req.user.id,
  })

// The assignee must be an active member; only managers can assign to someone else.
const resolveAssignee = async (req, assigneeId) => {
  const id = assigneeId ?? req.user.id
  if (id !== req.user.id && !req.permissions.has(MANAGE)) {
    throw new ApiError(403, 'You can only add tasks for yourself')
  }
  const member = await prisma.user.findFirst({
    where: { id, organizationId: req.orgId, isActive: true },
    select: { id: true, name: true },
  })
  if (!member) throw new ApiError(400, 'Assign the task to an active member of your organization')
  return member
}

export const createTask = async (req, input) => {
  const assignee = await resolveAssignee(req, input.assigneeId)
  const task = await prisma.task.create({
    data: {
      organizationId: req.orgId,
      title: input.title,
      description: input.description ?? null,
      dueDate: toDbDate(input.date),
      plannedDate: toDbDate(input.date),
      status: input.status,
      priority: input.priority,
      tags: input.tags,
      assigneeId: assignee.id,
      createdById: req.user.id,
    },
    include,
  })
  if (assignee.id !== req.user.id) {
    await logActivity({
      organizationId: req.orgId,
      actorId: req.user.id,
      action: `assigned a task to ${assignee.name}:`,
      target: task.title,
    })
    notifyAssigned(req, task)
  }
  return serialize(req, task)
}

const findEditable = async (req, id) => {
  const task = await prisma.task.findFirst({ where: { id, organizationId: req.orgId } })
  if (!task) throw new ApiError(404, 'Task not found')
  if (!canEdit(req, task)) throw new ApiError(403, 'Only the assignee or a manager can change this task')
  return task
}

export const updateTask = async (req, id, input) => {
  const task = await findEditable(req, id)
  const data = { ...input }
  delete data.date
  delete data.assigneeId
  // Rescheduling by hand starts the task afresh on the new day ("pending since" resets).
  if (input.date && input.date !== toIsoDate(task.dueDate)) {
    data.dueDate = toDbDate(input.date)
    data.plannedDate = toDbDate(input.date)
  }
  if (input.assigneeId && input.assigneeId !== task.assigneeId) {
    data.assigneeId = (await resolveAssignee(req, input.assigneeId)).id
  }
  const updated = await prisma.task.update({ where: { id: task.id }, data, include })
  if (data.assigneeId) notifyAssigned(req, updated)
  return serialize(req, updated)
}

export const deleteTask = async (req, id) => {
  const task = await findEditable(req, id)
  await prisma.task.delete({ where: { id: task.id } })
}
