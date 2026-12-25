import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { DEFAULT_SETTINGS, isWorkingDay } from './payrollCalc.js'

// Public holidays: paid days off for the whole organization, on top of each member's weekly off.
//
// A holiday is not a working day anywhere: it never counts as absent or as loss of pay (except under
// the sandwich rule, like a weekly off), leave requests don't use a day for it, and the morning
// summary isn't sent. Every member sees the list; hr.manage keeps it.
//
// Leave requests store the days they use, so adding or removing a holiday corrects the pending and
// approved ones that cover it. Salary slips aren't touched: Payroll flags those that changed.

const MANAGE = 'hr.manage'
const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const isoDate = (d) => d.toISOString().slice(0, 10)

const serialize = (h) => ({ id: h.id, date: isoDate(h.date), name: h.name })

/** The organization's holidays from `from` to `to` (ISO dates, both included), as a Set of ISO dates. */
export const holidaysBetween = async (organizationId, from, to) => {
  const rows = await prisma.holiday.findMany({
    where: { organizationId, date: { gte: toDbDate(from), lte: toDbDate(to) } },
    select: { date: true },
  })
  return new Set(rows.map((h) => isoDate(h.date)))
}

/** The holiday on a day, or null. */
export const holidayOn = async (organizationId, iso) => {
  const holiday = await prisma.holiday.findUnique({ where: { organizationId_date: { organizationId, date: toDbDate(iso) } } })
  return holiday?.name ?? null
}

export const list = async (req, year) => {
  const rows = await prisma.holiday.findMany({
    where: { organizationId: req.orgId, date: { gte: toDbDate(`${year}-01-01`), lte: toDbDate(`${year}-12-31`) } },
    orderBy: { date: 'asc' },
  })
  return { year, holidays: rows.map(serialize), canManage: req.permissions.has(MANAGE) }
}

// Gives back (sign -1) or takes (sign +1) the day that open and approved requests use for `iso`.
// Only for members who would work that day. Adds the ids of the corrected requests to `changed`.
const correctLeave = async (tx, organizationId, iso, sign, changed) => {
  const date = toDbDate(iso)
  const requests = await tx.leaveRequest.findMany({
    where: { organizationId, status: { in: ['pending', 'approved'] }, from: { lte: date }, to: { gte: date } },
    select: { id: true, userId: true, duration: true },
  })
  if (!requests.length) return
  const [own, rules] = await Promise.all([
    tx.employeeSalary.findMany({
      where: { organizationId, userId: { in: requests.map((r) => r.userId) }, weeklyOff: { not: null } },
      select: { userId: true, weeklyOff: true },
    }),
    tx.payrollSettings.findUnique({ where: { organizationId }, select: { weeklyOff: true } }),
  ])
  const offOf = new Map(own.map((s) => [s.userId, s.weeklyOff]))
  const day = { iso, weekday: date.getUTCDay() }
  const affected = requests.filter((r) => isWorkingDay(day, offOf.get(r.userId) ?? rules?.weeklyOff ?? DEFAULT_SETTINGS.weeklyOff))
  for (const [duration, step] of [['full_day', 1], ['half_day', 0.5]]) {
    const ids = affected.filter((r) => r.duration === duration).map((r) => r.id)
    if (!ids.length) continue
    await tx.leaveRequest.updateMany({
      // Never below zero, whatever the request counted when it was made.
      where: { id: { in: ids }, ...(sign < 0 ? { days: { gte: step } } : {}) },
      data: { days: sign < 0 ? { decrement: step } : { increment: step } },
    })
    ids.forEach((id) => changed.add(id))
  }
}

/** Runs a change to the list together with its leave corrections. Returns how many requests changed. */
const change = async (work) => {
  const changed = new Set()
  try {
    await prisma.$transaction((tx) => work(tx, changed), { timeout: 20000 })
  } catch (err) {
    if (err.code === 'P2002') throw new ApiError(409, 'There is already a holiday on that date')
    throw err
  }
  return changed.size
}

const find = async (req, id) => {
  const holiday = await prisma.holiday.findFirst({ where: { id, organizationId: req.orgId } })
  if (!holiday) throw new ApiError(404, 'Holiday not found')
  return holiday
}

export const add = async (req, { holidays }) => {
  const leavesChanged = await change(async (tx, changed) => {
    await tx.holiday.createMany({ data: holidays.map((h) => ({ organizationId: req.orgId, date: toDbDate(h.date), name: h.name })) })
    for (const h of holidays) await correctLeave(tx, req.orgId, h.date, -1, changed)
  })
  await logActivity({
    organizationId: req.orgId,
    actorId: req.user.id,
    action: holidays.length === 1 ? 'added the holiday' : `added ${holidays.length} holidays:`,
    target: holidays.map((h) => h.name).join(', ').slice(0, 200),
  })
  return { leavesChanged }
}

export const update = async (req, id, { date, name }) => {
  const holiday = await find(req, id)
  const before = isoDate(holiday.date)
  const leavesChanged = await change(async (tx, changed) => {
    await tx.holiday.update({ where: { id: holiday.id }, data: { date: toDbDate(date), name } })
    if (date === before) return
    await correctLeave(tx, req.orgId, before, 1, changed)
    await correctLeave(tx, req.orgId, date, -1, changed)
  })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'changed the holiday', target: name })
  return { leavesChanged }
}

export const remove = async (req, id) => {
  const holiday = await find(req, id)
  const leavesChanged = await change(async (tx, changed) => {
    await tx.holiday.delete({ where: { id: holiday.id } })
    await correctLeave(tx, req.orgId, isoDate(holiday.date), 1, changed)
  })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'removed the holiday', target: holiday.name })
  return { leavesChanged }
}
