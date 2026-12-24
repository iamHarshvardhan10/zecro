import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { discussionSummaryEmail } from '../mail/templates/discussionSummary.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { notify } from './notification.service.js'

// Daily discussion points.
//
// Note-taker ("scribe"): by default it rotates through the organization's active members in
// alphabetical order, one member per weekday (Monday to Friday; weekends have no automatic
// note-taker). A member with discussions.manage can override any day by choosing someone,
// or switch the day back to the rotation. The scribe (or any manager) records the points and
// emails the summary to every active member.
//
// Once a day gets its first point, its note-taker is saved on the day, so the history keeps
// who actually took the notes even when members join or leave and the rotation shifts.

const MANAGE = 'discussions.manage'
const DAY_MS = 24 * 60 * 60 * 1000
const EPOCH_MONDAY = Date.UTC(1970, 0, 5) // weekday counting starts on a Monday

// "2026-12-15" → the DATE column value (midnight UTC).
export const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
export const toIsoDate = (d) => d.toISOString().slice(0, 10)
const addDays = (iso, n) => toIsoDate(new Date(toDbDate(iso).getTime() + n * DAY_MS))

const personRef = (u) => (u ? { id: u.id, name: u.name } : null)

// ---------- A–Z rotation ----------

// Members who take notes, in order: active, not the Owner, by name A to Z.
const rotationMembers = async (organizationId) => {
  const users = await prisma.user.findMany({
    where: { organizationId, isActive: true, role: { isSystem: false } },
    select: { id: true, name: true, email: true },
  })
  return users.sort(
    (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.email.localeCompare(b.email),
  )
}

// Number of weekdays since EPOCH_MONDAY, or null for Saturday/Sunday.
const weekdayIndex = (iso) => {
  const days = Math.round((toDbDate(iso).getTime() - EPOCH_MONDAY) / DAY_MS)
  const weeks = Math.floor(days / 7)
  const dayOfWeek = days - weeks * 7 // 0 = Monday … 6 = Sunday
  return dayOfWeek >= 5 ? null : weeks * 5 + dayOfWeek
}

const rotationScribe = (members, iso) => {
  const index = weekdayIndex(iso)
  if (index === null || !members.length) return null
  return members[((index % members.length) + members.length) % members.length]
}

const nextWeekday = (iso) => {
  let next = addDays(iso, 1)
  while (weekdayIndex(next) === null) next = addDays(next, 1)
  return next
}

// The note-taker for a day: the one saved on the day, otherwise the rotation's pick.
const effectiveScribe = (day, members, iso) => {
  if (day?.scribe) return { scribe: day.scribe, auto: day.scribe.id === rotationScribe(members, iso)?.id }
  const scribe = rotationScribe(members, iso)
  return { scribe, auto: !!scribe }
}

// ---------- Days ----------

// Points in the order they were discussed: by time ("HH:MM" sorts as text), then as added.
// Points saved before times existed come last.
const dayInclude = {
  scribe: true,
  points: {
    include: { author: true, assignee: true },
    orderBy: [{ time: { sort: 'asc', nulls: 'last' } }, { position: 'asc' }],
  },
}

const findDay = (organizationId, date) =>
  prisma.discussionDay.findUnique({
    where: { organizationId_date: { organizationId, date: toDbDate(date) } },
    include: dayInclude,
  })

const canEdit = ({ user, permissions }, scribe) => permissions.has(MANAGE) || scribe?.id === user.id

const assertCanEdit = (req, scribe) => {
  if (canEdit(req, scribe)) return
  throw new ApiError(
    403,
    scribe
      ? `Only ${scribe.name} (today's note-taker) or a manager can record the points for this day`
      : 'There is no note-taker for this day',
  )
}

// Loads everything needed to answer for one day.
const loadContext = async (req, date) => {
  const [day, members] = await Promise.all([findDay(req.orgId, date), rotationMembers(req.orgId)])
  const { scribe, auto } = effectiveScribe(day, members, date)
  return { day, members, scribe, auto }
}

const serialize = async (req, date, ctx) => {
  const { day, members, scribe, auto } = ctx ?? (await loadContext(req, date))

  // Who's up next, so people know ahead of time.
  const nextDate = nextWeekday(date)
  const nextDay = await prisma.discussionDay.findUnique({
    where: { organizationId_date: { organizationId: req.orgId, date: toDbDate(nextDate) } },
    include: { scribe: true },
  })
  const next = effectiveScribe(nextDay, members, nextDate).scribe

  return {
    date,
    scribe: personRef(scribe),
    scribeSource: scribe ? (auto ? 'rotation' : 'manual') : null,
    nextScribe: next ? { ...personRef(next), date: nextDate } : null,
    points: (day?.points ?? []).map((p) => ({
      id: p.id,
      content: p.content,
      time: p.time,
      position: p.position,
      author: personRef(p.author),
      assignee: personRef(p.assignee),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    summarySentAt: day?.summarySentAt ?? null,
    summaryRecipients: day?.summaryRecipients ?? null,
    canEdit: canEdit(req, scribe),
    canManage: req.permissions.has(MANAGE),
  }
}

export const getDay = (req, date) => serialize(req, date)

// Members who can be chosen as note-taker, in rotation order.
export const listAssignees = (organizationId) => rotationMembers(organizationId)

// Members a discussion point can be assigned to: every active member, the Owner included, A to Z.
export const listMembers = (organizationId) =>
  prisma.user.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })

// The assignee must be an active member of the same organization.
const checkAssignee = async (organizationId, assigneeId) => {
  if (!assigneeId) return null
  const member = await prisma.user.findFirst({
    where: { id: assigneeId, organizationId, isActive: true },
    select: { id: true },
  })
  if (!member) throw new ApiError(400, 'Assign the point to an active member of your organization')
  return member.id
}

// userId null puts the day back on the A–Z rotation.
export const setScribe = async (req, date, scribeId) => {
  const { orgId, user: actor } = req
  let scribe = null
  if (scribeId) {
    scribe = await prisma.user.findFirst({
      where: { id: scribeId, organizationId: orgId, isActive: true },
      include: { role: true },
    })
    if (!scribe) throw new ApiError(400, 'Choose an active member of your organization')
    if (scribe.role.isSystem) throw new ApiError(400, 'The organization owner is not a note-taker')
  }

  await prisma.discussionDay.upsert({
    where: { organizationId_date: { organizationId: orgId, date: toDbDate(date) } },
    create: { organizationId: orgId, date: toDbDate(date), scribeId: scribe?.id ?? null },
    update: { scribeId: scribe?.id ?? null },
  })
  await logActivity({
    organizationId: orgId,
    actorId: actor.id,
    action: scribe ? `chose the note-taker for ${date}:` : 'put the note-taker back on the A–Z rotation for',
    target: scribe ? scribe.name : date,
  })
  return serialize(req, date)
}

const notifyAssigned = (req, assigneeId, content) =>
  notify(req.orgId, [assigneeId], {
    kind: 'task',
    title: `${req.user.name} gave you a discussion point`,
    body: content,
    href: '/dashboard/discussions',
    except: req.user.id,
  })

export const addPoint = async (req, date, { content, time, assigneeId }) => {
  const { orgId, user } = req
  const ctx = await loadContext(req, date)
  assertCanEdit(req, ctx.scribe)
  const assignee = await checkAssignee(orgId, assigneeId)

  // Create the day if needed and save its note-taker, so the history doesn't move with the rotation.
  const day = await prisma.discussionDay.upsert({
    where: { organizationId_date: { organizationId: orgId, date: toDbDate(date) } },
    create: { organizationId: orgId, date: toDbDate(date), scribeId: ctx.scribe?.id ?? null },
    update: ctx.day?.scribeId ? {} : { scribeId: ctx.scribe?.id ?? null },
  })

  const { _max } = await prisma.discussionPoint.aggregate({ where: { dayId: day.id }, _max: { position: true } })
  await prisma.discussionPoint.create({
    data: {
      organizationId: orgId,
      dayId: day.id,
      authorId: user.id,
      assigneeId: assignee,
      content,
      time,
      position: (_max.position ?? 0) + 1,
    },
  })
  notifyAssigned(req, assignee, content)
  return serialize(req, date)
}

const findPoint = async (req, id) => {
  const point = await prisma.discussionPoint.findFirst({
    where: { id, organizationId: req.orgId },
    include: { day: true },
  })
  if (!point) throw new ApiError(404, 'Discussion point not found')
  const date = toIsoDate(point.day.date)
  const ctx = await loadContext(req, date)
  assertCanEdit(req, ctx.scribe)
  return { point, date }
}

export const updatePoint = async (req, id, { content, time, assigneeId }) => {
  const { point, date } = await findPoint(req, id)
  const assignee = await checkAssignee(req.orgId, assigneeId)
  await prisma.discussionPoint.update({ where: { id: point.id }, data: { content, time, assigneeId: assignee } })
  if (assignee !== point.assigneeId) notifyAssigned(req, assignee, content)
  return serialize(req, date)
}

export const deletePoint = async (req, id) => {
  const { point, date } = await findPoint(req, id)
  await prisma.discussionPoint.delete({ where: { id: point.id } })
  return serialize(req, date)
}

// Emails the day's points to every active member, one message each so addresses stay private.
export const sendSummary = async (req, date) => {
  const { orgId, org, user: sender } = req
  const ctx = await loadContext(req, date)
  assertCanEdit(req, ctx.scribe)
  const { day, scribe } = ctx
  if (!day?.points.length) throw new ApiError(400, 'Add at least one discussion point before sending the summary')

  // Everyone gets the summary, the Owner included (the rotation list leaves the Owner out).
  const recipients = await prisma.user.findMany({
    where: { organizationId: orgId, isActive: true },
    select: { email: true },
  })

  const email = discussionSummaryEmail({
    organizationName: org.name,
    date: day.date,
    scribeName: scribe?.name,
    senderName: sender.name,
    points: day.points.map((p) => ({
      content: p.content,
      time: p.time,
      authorName: p.author?.name,
      assigneeName: p.assignee?.name,
    })),
    dashboardUrl: `${env.CLIENT_URL}/dashboard/discussions`,
  })

  // Small batches so a large team doesn't open dozens of SMTP connections at once.
  let sent = 0
  for (let i = 0; i < recipients.length; i += 10) {
    const batch = recipients.slice(i, i + 10)
    const results = await Promise.all(batch.map(({ email: to }) => sendMail({ to, ...email })))
    sent += results.filter(Boolean).length
  }
  if (!sent) {
    throw new ApiError(502, "The summary couldn't be emailed. Check the SMTP settings and try again.")
  }

  await prisma.discussionDay.update({
    where: { id: day.id },
    data: { summarySentAt: new Date(), summaryRecipients: sent },
  })
  await logActivity({ organizationId: orgId, actorId: sender.id, action: 'emailed the discussion summary for', target: date })

  return { day: await serialize(req, date), sent, failed: recipients.length - sent }
}

// Days with at least one point between from and to (inclusive), oldest first. Used by the export.
export const listDaysWithPoints = (organizationId, from, to) =>
  prisma.discussionDay.findMany({
    where: { organizationId, date: { gte: toDbDate(from), lte: toDbDate(to) }, points: { some: {} } },
    include: dayInclude,
    orderBy: { date: 'asc' },
  })
