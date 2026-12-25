import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { describeDates, leaveDecisionEmail, leaveRequestEmail } from '../mail/templates/leave.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { postAppUpdate } from './connectApp.js'
import { holidaysBetween } from './holiday.service.js'
import { notify, notifyPermission } from './notification.service.js'
import { weeklyOffOf } from './payroll.service.js'
import { isWorkingDay } from './payrollCalc.js'

// Leave.
//
// HR (hr.manage) sets how many days each member gets per calendar year (LeaveAllowance).
// A member asks for full days (only their working days count: Mon–Fri unless their weekly off in
// Payroll says otherwise, without the organization's holidays) or a half day, with a reason; HR is emailed and
// approves or rejects it, and the member is emailed the decision.
//
// Balance for a year:  total (allowance)  −  approved  =  remaining
// Pending requests hold days back too, so a member can ask for at most  remaining − pending.
// With nothing left (or no allowance set yet) the member can't ask for leave.
//
// Who can do what:
//   every member       asks for and withdraws their own leave
//   leaves.approve     gets the request emails, approves/rejects and cancels leave, sees all requests.
//                      Only HR, Managers and the Owner have it by default.
//   hr.view            sees everyone's requests and allowances
//   hr.manage          sets yearly allowances

const VIEW = 'hr.view'
const MANAGE = 'hr.manage'
const APPROVE = 'leaves.approve'
const DAY_MS = 24 * 60 * 60 * 1000

const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const toIsoDate = (d) => d.toISOString().slice(0, 10)
const currentYear = () => new Date().getUTCFullYear()
const yearRange = (year) => ({ gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) })
const personRef = (u) => (u ? { id: u.id, name: u.name } : null)
const num = (d) => (d == null ? 0 : Number(d))
const round1 = (n) => Math.round(n * 10) / 10

const leavesUrl = () => `${env.CLIENT_URL}/dashboard/leaves`

// Working days from `from` to `to`, both included, under the member's weekly off (see
// payrollCalc.isWorkingDay): Mon–Fri by default, Saturdays too for someone who works them. Holidays
// don't count.
const workingDays = (from, to, weeklyOff, holidays) => {
  let count = 0
  for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) {
    const d = new Date(t)
    if (isWorkingDay({ iso: toIsoDate(d), weekday: d.getUTCDay() }, weeklyOff, holidays)) count += 1
  }
  return count
}

const WEEK_LABEL = {
  sat_sun: 'Mon–Fri',
  sun: 'Mon–Sat',
  sun_alt_sat: 'Mon–Sat, except the 2nd and 4th Saturdays',
  sun_odd_sat: 'Mon–Sat, except the 1st and 3rd Saturdays',
}

// ---------- Balance ----------

const emptyBalance = (year) => ({ year, total: 0, approved: 0, pending: 0, remaining: 0, available: 0, isSet: false })

const toBalance = (year, allowance, approved, pending) => {
  const total = num(allowance?.totalDays)
  const remaining = round1(total - approved)
  return {
    year,
    total,
    approved: round1(approved),
    pending: round1(pending),
    remaining,
    // What can still be asked for: pending requests hold their days.
    available: round1(Math.max(0, remaining - pending)),
    isSet: !!allowance,
  }
}

// Balances for several members in one year, keyed by user id.
const balances = async (organizationId, userIds, year) => {
  const [allowances, sums] = await Promise.all([
    prisma.leaveAllowance.findMany({ where: { organizationId, year, userId: { in: userIds } } }),
    prisma.leaveRequest.groupBy({
      by: ['userId', 'status'],
      where: { organizationId, userId: { in: userIds }, from: yearRange(year), status: { in: ['approved', 'pending'] } },
      _sum: { days: true },
    }),
  ])
  const result = new Map()
  for (const id of userIds) {
    const allowance = allowances.find((a) => a.userId === id)
    const sum = (status) => num(sums.find((s) => s.userId === id && s.status === status)?._sum.days)
    result.set(id, toBalance(year, allowance, sum('approved'), sum('pending')))
  }
  return result
}

export const balanceOf = async (organizationId, userId, year) =>
  (await balances(organizationId, [userId], year)).get(userId) ?? emptyBalance(year)

// ---------- Requests ----------

const include = { user: true, reviewedBy: true }

const canCancel = (req, r) =>
  (r.status === 'pending' && r.userId === req.user.id) ||
  (req.permissions.has(APPROVE) && (r.status === 'pending' || r.status === 'approved'))

const serialize = (req, r) => ({
  id: r.id,
  user: personRef(r.user),
  type: r.type,
  duration: r.duration,
  halfDayPeriod: r.halfDayPeriod,
  from: toIsoDate(r.from),
  to: toIsoDate(r.to),
  days: num(r.days),
  reason: r.reason,
  status: r.status,
  reviewedBy: personRef(r.reviewedBy),
  reviewedAt: r.reviewedAt,
  reviewNote: r.reviewNote,
  createdAt: r.createdAt,
  canCancel: canCancel(req, r),
  canReview: r.status === 'pending' && req.permissions.has(APPROVE),
})

/** The signed-in member's balance and requests for a year. */
export const getMine = async (req, year = currentYear()) => {
  const [balance, requests, weeklyOff, holidays] = await Promise.all([
    balanceOf(req.orgId, req.user.id, year),
    prisma.leaveRequest.findMany({
      where: { organizationId: req.orgId, userId: req.user.id, from: yearRange(year) },
      include,
      orderBy: { from: 'desc' },
    }),
    weeklyOffOf(req.orgId, req.user.id),
    // The apply form can pick dates in another year than the one shown.
    holidaysBetween(req.orgId, `${Math.min(year, currentYear()) - 1}-01-01`, `${Math.max(year, currentYear()) + 1}-12-31`),
  ])
  return {
    balance,
    // Which days a request counts (the apply form shows the same count before sending).
    weeklyOff,
    holidays: [...holidays].sort(),
    requests: requests.map((r) => serialize(req, r)),
    // See everyone's requests (and the allowances tab).
    canView: req.permissions.has(VIEW) || req.permissions.has(APPROVE),
    canApprove: req.permissions.has(APPROVE),
    // Set yearly allowances.
    canManage: req.permissions.has(MANAGE),
  }
}

/** Everyone's requests (hr.view or leaves.approve), pending first, then newest. */
export const listRequests = async (req, { year = currentYear(), status }) => {
  const requests = await prisma.leaveRequest.findMany({
    where: { organizationId: req.orgId, from: yearRange(year), ...(status ? { status } : {}) },
    include,
    orderBy: [{ from: 'desc' }],
  })
  const order = { pending: 0, approved: 1, rejected: 2, cancelled: 3 }
  return requests.sort((a, b) => order[a.status] - order[b.status]).map((r) => serialize(req, r))
}

// Who gets the request email: active members with leaves.approve, i.e. HR, Managers and the
// Owner by default (the Owner role has every permission).
const reviewers = (organizationId, exceptUserId) =>
  prisma.user
    .findMany({
      where: { organizationId, isActive: true, id: { not: exceptUserId } },
      select: { email: true, role: { select: { isSystem: true, permissions: true } } },
    })
    .then((users) => users.filter((u) => u.role.isSystem || u.role.permissions.includes(APPROVE)))

export const apply = async (req, input) => {
  const { orgId, user, org } = req
  const halfDay = input.duration === 'half_day'
  const from = toDbDate(input.from)
  const to = halfDay ? from : toDbDate(input.to ?? input.from)
  const year = from.getUTCFullYear()

  const [weeklyOff, holidays] = await Promise.all([
    weeklyOffOf(orgId, user.id),
    holidaysBetween(orgId, toIsoDate(from), toIsoDate(to)),
  ])
  const week = WEEK_LABEL[weeklyOff] ?? WEEK_LABEL.sat_sun
  const days = halfDay ? 0.5 : workingDays(from, to, weeklyOff, holidays)
  if (halfDay && workingDays(from, from, weeklyOff, holidays) === 0) {
    throw new ApiError(400, holidays.size ? 'That day is a holiday, so you don’t need leave for it.' : `A half day must be on one of your working days (${week})`)
  }
  if (!days) {
    throw new ApiError(400, `These dates fall on your weekly off${holidays.size ? ' or a holiday' : ''}. Choose at least one working day (${week}).`)
  }

  // Not on top of another open or approved request (two different halves of one day are fine).
  const clashes = await prisma.leaveRequest.findMany({
    where: { userId: user.id, status: { in: ['pending', 'approved'] }, from: { lte: to }, to: { gte: from } },
  })
  const clash = clashes.find(
    (c) => !(halfDay && c.duration === 'half_day' && c.halfDayPeriod !== input.halfDayPeriod),
  )
  if (clash) {
    throw new ApiError(409, `You already have ${clash.status === 'pending' ? 'a pending' : 'approved'} leave on ${describeDates(clash)}`)
  }

  const balance = await balanceOf(orgId, user.id, year)
  if (!balance.isSet) {
    throw new ApiError(400, `HR hasn't set your leave allowance for ${year} yet, so you can't ask for leave.`)
  }
  if (balance.available <= 0) {
    throw new ApiError(400, `You have no leave left for ${year} (${balance.total} days, all used or requested).`)
  }
  if (days > balance.available) {
    throw new ApiError(
      400,
      `This needs ${days} day${days === 1 ? '' : 's'} but you have only ${balance.available} left for ${year}` +
        (balance.pending ? ` (${balance.pending} more are waiting for approval)` : '') +
        '.',
    )
  }

  const request = await prisma.leaveRequest.create({
    data: {
      organizationId: orgId,
      userId: user.id,
      type: input.type,
      duration: input.duration,
      halfDayPeriod: halfDay ? input.halfDayPeriod : null,
      from,
      to,
      days,
      reason: input.reason,
    },
    include,
  })

  notifyPermission(orgId, APPROVE, {
    kind: 'approval',
    title: `${user.name} asked for leave`,
    body: `${days === 0.5 ? 'Half day' : `${days} day${days === 1 ? '' : 's'}`} · ${describeDates(request)}`,
    href: '/dashboard/leaves',
    except: user.id,
  })
  // Email HR, one message each; replies go straight to the member.
  const recipients = await reviewers(orgId, user.id)
  const email = leaveRequestEmail({
    organizationName: org.name,
    employeeName: user.name,
    request: { ...request, days },
    balance,
    dashboardUrl: leavesUrl(),
  })
  const results = await Promise.all(recipients.map(({ email: to }) => sendMail({ to, replyTo: user.email, ...email })))
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'asked for leave:', target: describeDates(request) })
  postAppUpdate(orgId, 'leave_requested', {
    title: 'Leave request',
    text: `${user.name} asked for ${days === 0.5 ? 'a half day' : `${days} day${days === 1 ? '' : 's'}`} of ${input.type} leave: ${describeDates(request)}`,
    href: '/dashboard/leaves',
  })

  return {
    request: serialize(req, request),
    balance: await balanceOf(orgId, user.id, year),
    emailed: results.filter(Boolean).length,
  }
}

const findRequest = async (req, id) => {
  const request = await prisma.leaveRequest.findFirst({ where: { id, organizationId: req.orgId }, include })
  if (!request) throw new ApiError(404, 'Leave request not found')
  return request
}

export const review = async (req, id, { decision, note }) => {
  const request = await findRequest(req, id)
  if (request.status !== 'pending') throw new ApiError(409, `This request was already ${request.status}`)

  const year = request.from.getUTCFullYear()
  if (decision === 'approved') {
    // Allowances can be lowered after someone applies, so check again against what's approved.
    const balance = await balanceOf(req.orgId, request.userId, year)
    if (num(request.days) > balance.remaining) {
      throw new ApiError(
        400,
        `${request.user.name} has only ${balance.remaining} day${balance.remaining === 1 ? '' : 's'} left for ${year}. ` +
          'Raise their allowance or reject the request.',
      )
    }
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: request.id },
    data: { status: decision, reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: note ?? null },
    include,
  })
  const balance = await balanceOf(req.orgId, request.userId, year)

  notify(req.orgId, [request.userId], {
    kind: 'approval',
    title: `Your leave was ${decision}`,
    body: [describeDates(request), `by ${req.user.name}`, note].filter(Boolean).join(' · '),
    href: '/dashboard/leaves',
    except: req.user.id,
  })
  await sendMail({
    to: request.user.email,
    ...leaveDecisionEmail({
      organizationName: req.org.name,
      employeeName: request.user.name,
      reviewerName: req.user.name,
      request: { ...updated, days: num(updated.days) },
      balance,
      dashboardUrl: leavesUrl(),
    }),
  })
  await logActivity({
    organizationId: req.orgId,
    actorId: req.user.id,
    action: `${decision} the leave of ${request.user.name}:`,
    target: describeDates(request),
  })
  return serialize(req, updated)
}

/** The member withdraws a pending request, or an approver cancels an open or approved one (days come back). */
export const cancel = async (req, id) => {
  const request = await findRequest(req, id)
  if (!canCancel(req, request)) {
    throw new ApiError(
      request.status === 'pending' || request.status === 'approved' ? 403 : 409,
      request.status === 'approved'
        ? 'This leave is already approved. Ask HR or your manager to cancel it.'
        : request.status === 'pending'
          ? 'Only the member or a leave approver can cancel this request'
          : `This request is already ${request.status}`,
    )
  }
  const updated = await prisma.leaveRequest.update({ where: { id: request.id }, data: { status: 'cancelled' }, include })
  if (request.userId !== req.user.id) {
    notify(req.orgId, [request.userId], {
      kind: 'approval',
      title: 'Your leave was cancelled',
      body: `${describeDates(request)} · by ${req.user.name}`,
      href: '/dashboard/leaves',
    })
    await logActivity({
      organizationId: req.orgId,
      actorId: req.user.id,
      action: `cancelled the leave of ${request.user.name}:`,
      target: describeDates(request),
    })
  }
  return serialize(req, updated)
}

// ---------- Allowances ----------

/** Every active member with their allowance and balance for the year (hr.view or leaves.approve). */
export const listAllowances = async (req, year = currentYear()) => {
  const members = await prisma.user.findMany({
    where: { organizationId: req.orgId, isActive: true },
    select: { id: true, name: true, email: true, profile: { select: { designation: true } } },
    orderBy: { name: 'asc' },
  })
  const byUser = await balances(
    req.orgId,
    members.map((m) => m.id),
    year,
  )
  return {
    year,
    members: members.map((m) => ({
      member: { id: m.id, name: m.name, email: m.email, designation: m.profile?.designation ?? null },
      balance: byUser.get(m.id),
    })),
  }
}

export const setAllowance = async (req, userId, { year, totalDays }) => {
  const member = await prisma.user.findFirst({ where: { id: userId, organizationId: req.orgId }, select: { id: true, name: true } })
  if (!member) throw new ApiError(404, 'Member not found')

  const balance = await balanceOf(req.orgId, userId, year)
  if (totalDays < balance.approved) {
    throw new ApiError(
      400,
      `${member.name} has already taken ${balance.approved} approved day${balance.approved === 1 ? '' : 's'} in ${year}. ` +
        'The allowance cannot be lower than that.',
    )
  }

  await prisma.leaveAllowance.upsert({
    where: { userId_year: { userId, year } },
    create: { organizationId: req.orgId, userId, year, totalDays },
    update: { totalDays },
  })
  await logActivity({
    organizationId: req.orgId,
    actorId: req.user.id,
    action: `set the ${year} leave allowance to ${totalDays} days for`,
    target: member.name,
  })
  return balanceOf(req.orgId, userId, year)
}
