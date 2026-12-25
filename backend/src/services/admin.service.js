import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { isPushConfigured } from '../libs/push.js'
import { redisStatus } from '../libs/redis.js'
import { isMailConfigured } from '../mail/mailer.js'
import ApiError from '../utils/ApiError.js'
import { passwordStamp } from '../utils/tokens.js'
import { decryptSecret, matchingStep } from '../utils/totp.js'
import { hashPassword } from './auth.service.js'

// The platform admin panel (/admin): read-only monitoring of every organization.
//
// Account details and counts only. Nothing here may return what customers keep in Zecroo: no salaries,
// amounts, clients, chats, documents, or titles of anything.

const DAY_MS = 24 * 60 * 60 * 1000
const QUIET_DAYS = 14 // sessions last 7 days, so an active organization logs in more often than this
const TRIAL_SOON_DAYS = 7
const ago = (days) => new Date(Date.now() - days * DAY_MS)

// ---------- Signing in ----------

export const ADMIN_SESSION_HOURS = 8
const ALGORITHM = 'HS256'
const SESSION_KEY = `${env.JWT_SECRET}:platform-admin` // so a member's session is never valid here
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12)

// Changes with the password or the authenticator key: resetting the account ends its sessions.
const stampOf = (admin) => passwordStamp(`${admin.password}|${admin.totpSecret}`)

const log = (adminId, action, { ip, organizationId, target } = {}) =>
  prisma.platformAdminLog.create({ data: { adminId, action, ip: ip ?? null, organizationId: organizationId ?? null, target: target ?? null } })

export const adminOut = (a) => ({ id: a.id, name: a.name, email: a.email })

/** Returns { admin, token }. The same answer whichever of the three is wrong. */
export const login = async ({ email, password, code }, ip) => {
  const admin = await prisma.platformAdmin.findUnique({ where: { email } })
  const passwordOk = await bcrypt.compare(password, admin?.password ?? DUMMY_HASH)
  const step = admin && passwordOk && admin.isActive ? matchingStep(decryptSecret(admin.totpSecret), code) : null
  // Each code works once, also when it's sent twice at the same moment.
  const { count } =
    step === null
      ? { count: 0 }
      : await prisma.platformAdmin.updateMany({
          where: { id: admin.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
          data: { totpLastStep: step, lastLoginAt: new Date() },
        })
  if (!count) {
    if (admin) await log(admin.id, 'sign_in_failed', { ip })
    throw new ApiError(401, 'Wrong email, password or code. Each code works once: wait for the next one if you just used it.')
  }
  await log(admin.id, 'signed_in', { ip })
  return {
    admin,
    token: jwt.sign({ sub: admin.id, stamp: stampOf(admin) }, SESSION_KEY, { algorithm: ALGORITHM, expiresIn: `${ADMIN_SESSION_HOURS}h` }),
  }
}

/** The admin a session belongs to, or null. */
export const authenticateAdmin = async (token) => {
  let session
  try {
    session = jwt.verify(token, SESSION_KEY, { algorithms: [ALGORITHM] })
  } catch {
    return null
  }
  const admin = await prisma.platformAdmin.findUnique({ where: { id: session.sub } })
  return admin?.isActive && stampOf(admin) === session.stamp ? admin : null
}

/** Makes an admin, or gives an existing one a new password and authenticator key (scripts/create-admin.js). */
export const saveAdmin = async ({ email, name, password, encryptedSecret, totpLastStep }) => {
  const data = { name, password: await hashPassword(password), totpSecret: encryptedSecret, totpLastStep, isActive: true }
  return prisma.platformAdmin.upsert({ where: { email }, create: { email, ...data }, update: data })
}

// ---------- Overview ----------

const seenSince = (date) => ({ users: { some: { lastLoginAt: { gte: date } } } })
const VIEWS = {
  all: () => ({}),
  new: () => ({ createdAt: { gte: ago(30) } }),
  trial_ending: () => ({ subscriptionStatus: 'trialing', currentPeriodEnd: { gte: new Date(), lte: ago(-TRIAL_SOON_DAYS) } }),
  trial_ended: () => ({ subscriptionStatus: 'trialing', currentPeriodEnd: { lt: new Date() } }),
  quiet: () => ({ createdAt: { lt: ago(QUIET_DAYS) }, NOT: seenSince(ago(QUIET_DAYS)) }),
}
export const VIEW_KEYS = Object.keys(VIEWS)

export const overview = async () => {
  const count = (view) => prisma.organization.count({ where: VIEWS[view]() })
  const [total, newMonth, newWeek, trialEnding, trialEnded, quiet, members, activeMembers, plans, perPlan, signups, errors] = await Promise.all([
    count('all'),
    count('new'),
    prisma.organization.count({ where: { createdAt: { gte: ago(7) } } }),
    count('trial_ending'),
    count('trial_ended'),
    count('quiet'),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true, lastLoginAt: { gte: ago(30) } } }),
    listPlans(),
    prisma.organization.groupBy({ by: ['planId'], _count: { _all: true } }),
    prisma.organization.findMany({ where: { createdAt: { gte: ago(7 * 12) } }, select: { createdAt: true } }),
    prisma.systemError.count({ where: { lastSeenAt: { gte: ago(1) } } }),
  ])
  // Signups in each of the last 12 weeks, oldest first.
  const weeks = Array.from({ length: 12 }, (_, i) => ({ from: ago(7 * (12 - i)), count: 0 }))
  for (const s of signups) {
    const weeksAgo = Math.min(11, Math.max(0, Math.floor((Date.now() - s.createdAt.getTime()) / (7 * DAY_MS))))
    weeks[11 - weeksAgo].count += 1
  }
  return {
    organizations: { total, newWeek, newMonth, trialEnding, trialEnded, quiet },
    members: { total: members, active: activeMembers },
    plans: plans.map((p) => ({ ...p, count: perPlan.find((g) => g.planId === p.id)?._count._all ?? 0 })),
    signups: weeks,
    errorsToday: errors,
  }
}

const listPlans = () => prisma.plan.findMany({ select: { id: true, code: true, name: true }, orderBy: { sortOrder: 'asc' } })

// ---------- Organizations ----------

const PAGE_SIZE = 25
const organizationInclude = {
  plan: { select: { id: true, code: true, name: true, maxMembers: true } },
  // The Owner role is the only system role.
  users: { where: { role: { isSystem: true } }, select: { name: true, email: true }, orderBy: { createdAt: 'asc' }, take: 1 },
}

const organizationOut = (o, usage) => ({
  id: o.id,
  name: o.name,
  owner: o.users[0] ?? null,
  plan: o.plan,
  status: o.subscriptionStatus,
  periodEnd: o.currentPeriodEnd,
  members: usage?._count._all ?? 0,
  lastLoginAt: usage?._max.lastLoginAt ?? null,
  createdAt: o.createdAt,
})

const memberUsage = async (organizationIds) => {
  const rows = await prisma.user.groupBy({
    by: ['organizationId'],
    where: { organizationId: { in: organizationIds }, isActive: true },
    _count: { _all: true },
    _max: { lastLoginAt: true },
  })
  return new Map(rows.map((r) => [r.organizationId, r]))
}

export const listOrganizations = async ({ q, plan, view, page }) => {
  // % and _ are wildcards in LIKE: look for them as typed.
  const has = q && { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
  const where = {
    AND: [
      VIEWS[view](),
      plan ? { plan: { code: plan } } : {},
      has ? { OR: [{ name: has }, { users: { some: { role: { isSystem: true }, OR: [{ email: has }, { name: has }] } } }] } : {},
    ],
  }
  const [total, rows, plans] = await Promise.all([
    prisma.organization.count({ where }),
    prisma.organization.findMany({
      where,
      include: organizationInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    listPlans(),
  ])
  const usage = await memberUsage(rows.map((o) => o.id))
  return { organizations: rows.map((o) => organizationOut(o, usage.get(o.id))), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), plans }
}

// What each module's use is counted by.
const MODULES = [
  ['Clients', 'client'],
  ['Deals', 'lead'],
  ['Projects', 'project'],
  ['Tasks', 'task'],
  ['Proposals', 'proposal'],
  ['Invoices', 'invoice'],
  ['Expenses', 'expense'],
  ['Documents', 'document'],
  ['Payslips', 'payslip'],
  ['Attendance check-ins', 'attendanceRecord'],
  ['Leave requests', 'leaveRequest'],
  ['Inventory items', 'inventoryItem'],
  ['Chat messages', 'chatMessage'],
  ['Meetings', 'meeting'],
  ['Schedule events', 'calendarEvent'],
]

const storageOf = async (organizationId) => {
  const sum = async (model, where) => (await prisma[model].aggregate({ where, _sum: { size: true } }))._sum.size ?? 0
  const [chat, employees, receipts, bills, recordings] = await Promise.all([
    sum('chatAttachment', { organizationId }),
    sum('employeeFile', { organizationId }),
    sum('expenseReceipt', { expense: { organizationId } }),
    sum('vendorBillFile', { bill: { organizationId } }),
    sum('meetingRecording', { meeting: { organizationId } }),
  ])
  return [
    { label: 'Chat files', bytes: chat },
    { label: 'Employee files', bytes: employees },
    { label: 'Receipts and bills', bytes: receipts + bills },
    { label: 'Meeting recordings', bytes: recordings },
  ]
}

export const getOrganization = async (admin, id, ip) => {
  const o = await prisma.organization.findUnique({ where: { id }, include: organizationInclude })
  if (!o) throw new ApiError(404, 'Organization not found')
  // Logged before anything is shown.
  await log(admin.id, 'opened_organization', { ip, organizationId: o.id, target: o.name })

  const since = ago(30)
  const [usage, members, modules, storage] = await Promise.all([
    memberUsage([id]),
    prisma.user.findMany({
      where: { organizationId: id },
      select: { id: true, name: true, email: true, isActive: true, lastLoginAt: true, createdAt: true, role: { select: { name: true } } },
      orderBy: [{ isActive: 'desc' }, { lastLoginAt: { sort: 'desc', nulls: 'last' } }],
    }),
    Promise.all(
      MODULES.map(async ([label, model]) => {
        const [total, recent] = await Promise.all([
          prisma[model].count({ where: { organizationId: id } }),
          prisma[model].count({ where: { organizationId: id, createdAt: { gte: since } } }),
        ])
        return { label, total, recent }
      }),
    ),
    storageOf(id),
  ])
  return {
    ...organizationOut(o, usage.get(id)),
    industry: o.industry,
    country: o.country,
    memberList: members.map(({ role, ...m }) => ({ ...m, role: role.name })),
    modules,
    storage,
  }
}

// ---------- System health and the admin log ----------

export const health = async () => ({
  services: [
    { label: 'Email (SMTP)', ok: isMailConfigured, detail: isMailConfigured ? 'Set up' : 'Not set up: emails are only printed in the server console' },
    { label: 'Redis cache', ok: redisStatus() === 'up', detail: { up: 'Connected', down: 'Not reachable: reading from the database', disabled: 'Not used' }[redisStatus()] },
    { label: 'Background jobs', ok: env.ENABLE_JOBS, detail: env.ENABLE_JOBS ? 'On' : 'Off on this server' },
    { label: 'Browser notifications', ok: isPushConfigured, detail: isPushConfigured ? 'Set up' : 'Not set up' },
    {
      label: 'Visitor addresses',
      ok: Boolean(env.CLIENT_IP_HEADER || env.TRUST_PROXY_HOPS),
      detail: env.CLIENT_IP_HEADER || env.TRUST_PROXY_HOPS ? 'Known' : 'Unknown: all visitors share one login limit',
    },
  ],
  errors: await prisma.systemError.findMany({
    where: { lastSeenAt: { gte: ago(30) } },
    select: { id: true, kind: true, source: true, error: true, location: true, count: true, firstSeenAt: true, lastSeenAt: true },
    orderBy: { lastSeenAt: 'desc' },
    take: 100,
  }),
})

export const listLog = async () =>
  prisma.platformAdminLog.findMany({
    select: { id: true, action: true, target: true, organizationId: true, ip: true, createdAt: true, admin: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
