import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { invalidate, keys } from './cache.service.js'
import * as members from './member.service.js'
import { notify } from './notification.service.js'
import { updateTeamMember } from './team.service.js'

// People (HR): one employee record put together from the Team profile (MemberProfile), the payroll
// record (EmployeeSalary: employee ID, PAN, bank) and the EmploymentRecord, plus the lifecycle:
//
//   joins → probation ──confirm──▶ confirmed ──resigns / is let go──▶ notice_period ──last day──▶ exited
//                                                   ◀── withdraw ───┘
//
// Who can do what:
//   hr.view    sees the dashboard, records, checklists, letters and files (not bank / ID numbers)
//   hr.manage  changes them and sees bank / ID numbers
//   members.manage is also needed to deactivate a leaver's login (done through member.service).

export const VIEW = 'hr.view'
export const MANAGE = 'hr.manage'

const DAY_MS = 24 * 60 * 60 * 1000
export const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
export const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : iso) // keeps null / undefined
const addDays = (iso, n) => isoDate(new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * DAY_MS))
const addMonths = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return isoDate(d)
}
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / DAY_MS)
export const dayIn = (tz, at = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
export const orgTimeZone = async (organizationId) =>
  (await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true } }))?.timeZone ?? 'Asia/Kolkata'
export const orgToday = async (organizationId) => dayIn(await orgTimeZone(organizationId))

// ---------- Settings ----------

export const DEFAULT_ONBOARDING = [
  { title: 'Send the offer letter and get it signed', owner: 'hr', dueDays: -7 },
  { title: 'Collect ID proofs, photo, PAN, bank details and certificates', owner: 'hr', dueDays: 0 },
  { title: 'Create email and work tool accounts', owner: 'it', dueDays: -1 },
  { title: 'Give laptop, ID card and other equipment', owner: 'it', dueDays: 0 },
  { title: 'Add salary and bank details in Payroll', owner: 'hr', dueDays: 0 },
  { title: 'Set the leave allowance', owner: 'hr', dueDays: 0 },
  { title: 'Issue the appointment letter', owner: 'hr', dueDays: 1 },
  { title: 'Introduce to the team and walk through the office', owner: 'manager', dueDays: 0 },
  { title: 'Agree goals for the probation period', owner: 'manager', dueDays: 7 },
  { title: 'Fill in My profile (photo, phone, emergency contact)', owner: 'employee', dueDays: 2 },
]

export const DEFAULT_OFFBOARDING = [
  { title: 'Accept the resignation and confirm the last working day', owner: 'hr', dueDays: -25 },
  { title: 'Hand over work and documents', owner: 'manager', dueDays: -3 },
  { title: 'Collect laptop, ID card and all company equipment', owner: 'it', dueDays: 0 },
  { title: 'Remove access to email and work tools', owner: 'it', dueDays: 0 },
  { title: 'Exit interview', owner: 'hr', dueDays: -2 },
  { title: 'Full and final settlement', owner: 'hr', dueDays: 30 },
  { title: 'Issue relieving and experience letters', owner: 'hr', dueDays: 0 },
  { title: 'Deactivate the login', owner: 'hr', dueDays: 0 },
]

export const LETTER_KINDS = ['offer', 'appointment', 'confirmation', 'relieving', 'experience']

const settingsOut = (s) => ({
  probationMonths: s.probationMonths,
  noticePeriodDays: s.noticePeriodDays,
  onboardingTasks: s.onboardingTasks,
  offboardingTasks: s.offboardingTasks,
  letterTemplates: s.letterTemplates ?? {},
})

const DEFAULTS = {
  probationMonths: 6,
  noticePeriodDays: 30,
  onboardingTasks: DEFAULT_ONBOARDING,
  offboardingTasks: DEFAULT_OFFBOARDING,
  letterTemplates: {},
}

export const loadSettings = async (organizationId) =>
  settingsOut((await prisma.hrSettings.findUnique({ where: { organizationId } })) ?? DEFAULTS)

export const getSettings = (req) => loadSettings(req.orgId)

export const updateSettings = async (req, data) => {
  if (data.letterTemplates) {
    const ids = Object.values(data.letterTemplates).filter(Boolean)
    const found = await prisma.documentTemplate.count({ where: { organizationId: req.orgId, id: { in: ids } } })
    if (found !== new Set(ids).size) throw new ApiError(400, 'One of the chosen letter templates no longer exists')
  }
  const row = await prisma.hrSettings.upsert({
    where: { organizationId: req.orgId },
    create: { ...DEFAULTS, ...data, organizationId: req.orgId },
    update: data,
  })
  return settingsOut(row)
}

// ---------- Employees ----------

const userInclude = {
  role: { select: { name: true, isSystem: true } },
  profile: { include: { reportsTo: { select: { id: true, name: true } } } },
  salary: { select: { employeeCode: true, pan: true, bankName: true, bankAccount: true, amounts: true } },
  employment: true,
}

const PRIVATE_FIELDS = ['personalEmail', 'bloodGroup', 'currentAddress', 'permanentAddress', 'aadhaarLast4', 'uan', 'esicNumber', 'ifscCode']

/** What's missing from someone's record, for the "needs attention" list. */
const missingOf = (u) =>
  [
    !u.profile?.dateOfJoining && 'joining date',
    !u.profile?.designation && 'designation',
    !u.profile?.department && 'department',
    !u.salary?.employeeCode && 'employee ID',
    !u.employment && 'employment details',
  ].filter(Boolean)

const summaryOf = (u, today, checklists = []) => {
  const e = u.employment
  const p = u.profile
  const open = (kind) => {
    const c = checklists.find((x) => x.userId === u.id && x.kind === kind && !x.completedAt)
    return c ? { id: c.id, done: c.tasks.filter((t) => t.doneAt).length, total: c.tasks.length } : null
  }
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    isActive: u.isActive,
    role: u.role.name,
    designation: p?.designation ?? null,
    department: p?.department ?? null,
    dateOfJoining: isoDate(p?.dateOfJoining),
    joiningSoon: !!p?.dateOfJoining && isoDate(p.dateOfJoining) > today,
    manager: p?.reportsTo ?? null,
    employeeCode: u.salary?.employeeCode ?? null,
    employmentType: e?.employmentType ?? null,
    status: e?.status ?? null,
    probationEndDate: isoDate(e?.probationEndDate),
    probationOverdue: e?.status === 'probation' && !!e.probationEndDate && isoDate(e.probationEndDate) < today,
    lastWorkingDay: isoDate(e?.lastWorkingDay),
    onboarding: open('onboarding'),
    offboarding: open('offboarding'),
    missing: missingOf(u),
  }
}

export const listEmployees = async (req) => {
  const [users, checklists, today] = await Promise.all([
    prisma.user.findMany({ where: { organizationId: req.orgId }, include: userInclude, orderBy: { name: 'asc' } }),
    prisma.hrChecklist.findMany({ where: { organizationId: req.orgId, completedAt: null }, include: { tasks: { select: { doneAt: true } } } }),
    orgToday(req.orgId),
  ])
  // Former members stay listed only if HR has a record for them (so their letters and files remain reachable).
  return users.filter((u) => u.isActive || u.employment).map((u) => summaryOf(u, today, checklists))
}

export const findUser = async (organizationId, id) => {
  const user = await prisma.user.findFirst({ where: { id, organizationId }, include: userInclude })
  if (!user) throw new ApiError(404, 'Employee not found')
  return user
}

const monthsBetween = (a, b) => {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.max(0, (by - ay) * 12 + (bm - am) - (bd < ad ? 1 : 0))
}

export const getEmployee = async (req, id) => {
  const user = await findUser(req.orgId, id)
  const canManage = req.permissions.has(MANAGE)
  const [today, settings, checklists, letters, files, assets] = await Promise.all([
    orgToday(req.orgId),
    loadSettings(req.orgId),
    prisma.hrChecklist.findMany({
      where: { userId: id, organizationId: req.orgId },
      include: { tasks: { include: taskInclude, orderBy: { position: 'asc' } }, createdBy: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.employeeLetter.findMany({
      where: { userId: id, organizationId: req.orgId },
      include: { document: { select: { id: true, title: true, status: true, lastSentAt: true, updatedAt: true } }, createdBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.employeeFile.findMany({
      where: { userId: id, organizationId: req.orgId },
      select: { id: true, name: true, category: true, contentType: true, size: true, note: true, createdAt: true, uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.inventoryAsset.findMany({
      where: { organizationId: req.orgId, assignedToId: id, status: 'assigned' },
      include: { item: { select: { name: true } } },
      orderBy: { assignedAt: 'asc' },
    }),
  ])
  const e = user.employment
  const p = user.profile
  const doj = isoDate(p?.dateOfJoining)
  return {
    ...summaryOf(user, today, checklists),
    canManage,
    profile: {
      phone: p?.phone ?? null,
      location: p?.location ?? null,
      dateOfBirth: isoDate(p?.dateOfBirth),
      emergencyContactName: p?.emergencyContactName ?? null,
      emergencyContactPhone: p?.emergencyContactPhone ?? null,
      monthsAtCompany: doj && doj <= today ? monthsBetween(doj, e?.lastWorkingDay && isoDate(e.lastWorkingDay) < today ? isoDate(e.lastWorkingDay) : today) : null,
    },
    employment: {
      employmentType: e?.employmentType ?? null,
      status: e?.status ?? null,
      probationEndDate: isoDate(e?.probationEndDate),
      confirmationDate: isoDate(e?.confirmationDate),
      noticePeriodDays: e?.noticePeriodDays ?? null,
      resignationDate: isoDate(e?.resignationDate),
      lastWorkingDay: isoDate(e?.lastWorkingDay),
      exitType: e?.exitType ?? null,
      exitReason: e?.exitReason ?? null,
      rehireEligible: e?.rehireEligible ?? null,
    },
    defaults: { probationMonths: settings.probationMonths, noticePeriodDays: settings.noticePeriodDays },
    // Bank and ID numbers only for hr.manage.
    private: canManage
      ? {
          pan: user.salary?.pan ?? null,
          bankName: user.salary?.bankName ?? null,
          bankAccount: user.salary?.bankAccount ?? null,
          ...Object.fromEntries(PRIVATE_FIELDS.map((k) => [k, e?.[k] ?? null])),
        }
      : null,
    checklists: checklists.map(checklistOut),
    letters: letters.map((l) => ({
      id: l.id,
      kind: l.kind,
      document: l.document,
      createdBy: l.createdBy?.name ?? null,
      createdAt: l.createdAt,
    })),
    files: files.map((f) => ({ ...f, uploadedBy: f.uploadedBy?.name ?? null })),
    assets: assets.map((a) => ({ id: a.id, assetTag: a.assetTag, serialNumber: a.serialNumber, item: a.item.name, assignedAt: a.assignedAt, condition: a.condition })),
  }
}

/** Saves any of: work details (Team), employee ID / PAN / bank (Payroll), employment and private details. */
export const updateEmployee = async (req, id, data) => {
  const user = await findUser(req.orgId, id)
  const canSeePrivate = req.permissions.has(MANAGE)
  const { work, ids, employment, private: priv } = data

  if (work && Object.keys(work).length) await updateTeamMember(req, id, work)

  const salaryData = {
    ...(ids?.employeeCode !== undefined ? { employeeCode: ids.employeeCode } : {}),
    ...(canSeePrivate && priv ? Object.fromEntries(['pan', 'bankName', 'bankAccount'].filter((k) => priv[k] !== undefined).map((k) => [k, priv[k]])) : {}),
  }
  if (Object.keys(salaryData).length) {
    await prisma.employeeSalary.upsert({
      where: { userId: id },
      create: { ...salaryData, userId: id, organizationId: req.orgId },
      update: salaryData,
    })
  }

  const recordData = {
    ...(employment ?? {}),
    ...(priv ? Object.fromEntries(PRIVATE_FIELDS.filter((k) => priv[k] !== undefined).map((k) => [k, priv[k]])) : {}),
  }
  for (const k of ['probationEndDate', 'confirmationDate', 'resignationDate', 'lastWorkingDay']) {
    if (k in recordData) recordData[k] = toDbDate(recordData[k])
  }
  // A new record on probation gets its end date from the joining date and the probation length.
  if (!user.employment && (recordData.status ?? 'probation') === 'probation' && recordData.probationEndDate === undefined) {
    const doj = work?.dateOfJoining ?? isoDate(user.profile?.dateOfJoining)
    if (doj) recordData.probationEndDate = toDbDate(addMonths(doj, (await loadSettings(req.orgId)).probationMonths))
  }
  if (Object.keys(recordData).length || !user.employment) {
    await prisma.employmentRecord.upsert({
      where: { userId: id },
      create: { ...recordData, userId: id, organizationId: req.orgId },
      update: recordData,
    })
  }
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'updated the employee record of', target: user.name })
  return getEmployee(req, id)
}

const record = async (req, id) => {
  const user = await findUser(req.orgId, id)
  if (!user.employment) {
    await prisma.employmentRecord.create({ data: { userId: id, organizationId: req.orgId } })
    return findUser(req.orgId, id)
  }
  return user
}

export const confirm = async (req, id, { confirmationDate }) => {
  const user = await record(req, id)
  if (user.employment.status !== 'probation') throw new ApiError(409, `${user.name} isn’t on probation`)
  await prisma.employmentRecord.update({ where: { userId: id }, data: { status: 'confirmed', confirmationDate: toDbDate(confirmationDate) } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'confirmed the employment of', target: user.name })
  return getEmployee(req, id)
}

/** Resignation or termination: notice period, last working day, and (optionally) the offboarding checklist. */
export const startExit = async (req, id, data) => {
  const user = await record(req, id)
  if (user.employment.status === 'exited') throw new ApiError(409, `${user.name} has already left`)
  if (data.lastWorkingDay < data.resignationDate) throw new ApiError(400, 'The last working day can’t be before the resignation date')
  await prisma.employmentRecord.update({
    where: { userId: id },
    data: {
      status: 'notice_period',
      resignationDate: toDbDate(data.resignationDate),
      lastWorkingDay: toDbDate(data.lastWorkingDay),
      exitType: data.exitType,
      exitReason: data.exitReason ?? null,
    },
  })
  if (data.startChecklist) await startChecklist(req, id, 'offboarding', { quiet: true })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `recorded the exit (${data.exitType.replace('_', ' ')}) of`, target: user.name })
  return getEmployee(req, id)
}

/** The resignation was withdrawn: back to confirmed (or probation), open offboarding removed. */
export const withdrawExit = async (req, id) => {
  const user = await record(req, id)
  if (user.employment.status !== 'notice_period') throw new ApiError(409, `${user.name} isn’t serving notice`)
  await prisma.$transaction([
    prisma.employmentRecord.update({
      where: { userId: id },
      data: {
        status: user.employment.confirmationDate ? 'confirmed' : 'probation',
        resignationDate: null,
        lastWorkingDay: null,
        exitType: null,
        exitReason: null,
      },
    }),
    prisma.hrChecklist.deleteMany({ where: { userId: id, kind: 'offboarding', completedAt: null } }),
  ])
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'withdrew the exit of', target: user.name })
  return getEmployee(req, id)
}

/** Marks someone as having left; optionally deactivates their login (needs members.manage). */
export const completeExit = async (req, id, { rehireEligible, deactivate }) => {
  const user = await record(req, id)
  if (user.employment.status !== 'notice_period') throw new ApiError(409, 'Record the resignation or exit first')
  if (deactivate && user.isActive) {
    if (!req.permissions.has('members.manage')) throw new ApiError(403, 'Deactivating a login needs the “Change roles, deactivate & remove members” permission')
    await members.updateMember(req, id, { isActive: false })
  }
  await prisma.employmentRecord.update({
    where: { userId: id },
    data: { status: 'exited', rehireEligible: rehireEligible ?? null, lastWorkingDay: user.employment.lastWorkingDay ?? toDbDate(await orgToday(req.orgId)) },
  })
  await invalidate(keys.team(req.orgId))
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'completed the exit of', target: user.name })
  return getEmployee(req, id)
}

// ---------- Checklists ----------

export const taskInclude = {
  assignee: { select: { id: true, name: true } },
  doneBy: { select: { id: true, name: true } },
}

export const checklistOut = (c) => ({
  id: c.id,
  kind: c.kind,
  userId: c.userId,
  user: c.user ? { id: c.user.id, name: c.user.name, designation: c.user.profile?.designation ?? null } : undefined,
  anchorDate: isoDate(c.anchorDate),
  completedAt: c.completedAt,
  createdBy: c.createdBy ?? null,
  createdAt: c.createdAt,
  done: c.tasks.filter((t) => t.doneAt).length,
  total: c.tasks.length,
  tasks: c.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    owner: t.owner,
    assignee: t.assignee,
    dueDate: isoDate(t.dueDate),
    doneAt: t.doneAt,
    doneBy: t.doneBy,
    note: t.note,
  })),
})

/** Copies the organization's onboarding / offboarding tasks for a member. */
export const startChecklist = async (req, id, kind, { quiet } = {}) => {
  const user = await findUser(req.orgId, id)
  const open = await prisma.hrChecklist.findFirst({ where: { userId: id, kind, completedAt: null } })
  if (open) {
    if (quiet) return open
    throw new ApiError(409, `${user.name} already has an open ${kind} checklist`)
  }
  const anchor =
    kind === 'onboarding' ? isoDate(user.profile?.dateOfJoining) : isoDate(user.employment?.lastWorkingDay)
  if (!anchor) {
    throw new ApiError(400, kind === 'onboarding' ? `Set ${user.name}’s joining date first` : `Record ${user.name}’s last working day first`)
  }
  const settings = await loadSettings(req.orgId)
  const tasks = kind === 'onboarding' ? settings.onboardingTasks : settings.offboardingTasks
  const assigneeFor = (owner) => (owner === 'employee' ? id : owner === 'manager' ? (user.profile?.reportsToId ?? null) : null)
  const checklist = await prisma.hrChecklist.create({
    data: {
      organizationId: req.orgId,
      userId: id,
      kind,
      anchorDate: toDbDate(anchor),
      createdById: req.user.id,
      tasks: {
        create: tasks.map((t, i) => ({
          title: t.title,
          owner: t.owner,
          assigneeId: assigneeFor(t.owner),
          dueDate: toDbDate(addDays(anchor, Number(t.dueDays) || 0)),
          position: i,
        })),
      },
    },
  })
  // One notification each, however many items they got.
  notify(req.orgId, tasks.map((t) => assigneeFor(t.owner)), {
    kind: 'task',
    title: `You have ${kind} checklist items`,
    body: `For ${user.name}`,
    href: '/dashboard',
    except: req.user.id,
  })
  if (!quiet) logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `started ${kind} for`, target: user.name })
  return checklist
}

// ---------- Dashboard ----------

/** Days from today (ISO) until the next yearly occurrence of a month/day (0 = today). */
const daysUntilYearly = (today, date) => {
  const [y] = today.split('-').map(Number)
  const md = date.slice(5)
  // 29 Feb in a non-leap year falls on 1 Mar.
  const at = (year) => {
    const iso = `${year}-${md}`
    return isoDate(new Date(`${iso}T00:00:00Z`)) === iso ? iso : `${year}-03-01`
  }
  const thisYear = at(y)
  return thisYear >= today ? daysBetween(today, thisYear) : daysBetween(today, at(y + 1))
}

export const dashboard = async (req) => {
  const today = await orgToday(req.orgId)
  const in30 = addDays(today, 30)
  const monthStart = `${today.slice(0, 7)}-01`
  const [users, attendance, leavesToday, pendingLeaves, checklists, overdueTasks] = await Promise.all([
    prisma.user.findMany({ where: { organizationId: req.orgId }, include: userInclude }),
    prisma.attendanceRecord.findMany({ where: { organizationId: req.orgId, date: toDbDate(today) }, select: { userId: true, checkOutAt: true } }),
    prisma.leaveRequest.findMany({
      where: { organizationId: req.orgId, status: 'approved', from: { lte: toDbDate(today) }, to: { gte: toDbDate(today) } },
      select: { userId: true, type: true, duration: true, to: true, user: { select: { name: true } } },
    }),
    prisma.leaveRequest.count({ where: { organizationId: req.orgId, status: 'pending' } }),
    prisma.hrChecklist.findMany({
      where: { organizationId: req.orgId, completedAt: null },
      include: { tasks: { select: { doneAt: true, dueDate: true } }, user: { select: { id: true, name: true } } },
      orderBy: { anchorDate: 'asc' },
    }),
    prisma.hrChecklistTask.count({
      where: { doneAt: null, dueDate: { lt: toDbDate(today) }, checklist: { organizationId: req.orgId, completedAt: null } },
    }),
  ])

  const active = users.filter((u) => u.isActive)
  const ref = (u, extra = {}) => ({ id: u.id, name: u.name, designation: u.profile?.designation ?? null, department: u.profile?.department ?? null, ...extra })
  const count = (list, key) =>
    Object.entries(list.reduce((acc, x) => ((acc[key(x) ?? 'Not set'] = (acc[key(x) ?? 'Not set'] ?? 0) + 1), acc), {}))
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)

  const joined = (u) => isoDate(u.profile?.dateOfJoining)
  const lwd = (u) => isoDate(u.employment?.lastWorkingDay)

  return {
    today,
    stats: {
      headcount: active.filter((u) => !joined(u) || joined(u) <= today).length,
      presentToday: new Set(attendance.map((a) => a.userId)).size,
      onLeaveToday: new Set(leavesToday.map((l) => l.userId)).size,
      pendingLeaves,
      onProbation: active.filter((u) => u.employment?.status === 'probation').length,
      onNotice: active.filter((u) => u.employment?.status === 'notice_period').length,
      joinedThisMonth: users.filter((u) => joined(u) && joined(u) >= monthStart && joined(u) <= today).length,
      leftThisMonth: users.filter((u) => u.employment?.status === 'exited' && lwd(u) && lwd(u) >= monthStart && lwd(u) <= today).length,
      overdueTasks,
    },
    byDepartment: count(active, (u) => u.profile?.department),
    byType: count(active.filter((u) => u.employment), (u) => u.employment.employmentType),
    onLeaveToday: leavesToday.map((l) => ({ id: l.userId, name: l.user.name, type: l.type, halfDay: l.duration === 'half_day', until: isoDate(l.to) })),
    upcomingJoiners: users
      .filter((u) => joined(u) && joined(u) > today && joined(u) <= addDays(today, 60))
      .sort((a, b) => joined(a).localeCompare(joined(b)))
      .map((u) => ref(u, { date: joined(u) })),
    leaving: active
      .filter((u) => u.employment?.status === 'notice_period')
      .sort((a, b) => (lwd(a) ?? '9').localeCompare(lwd(b) ?? '9'))
      .map((u) => ref(u, { date: lwd(u), overdue: !!lwd(u) && lwd(u) < today })),
    probationDue: active
      .filter((u) => u.employment?.status === 'probation' && u.employment.probationEndDate && isoDate(u.employment.probationEndDate) <= in30)
      .sort((a, b) => isoDate(a.employment.probationEndDate).localeCompare(isoDate(b.employment.probationEndDate)))
      .map((u) => ref(u, { date: isoDate(u.employment.probationEndDate), overdue: isoDate(u.employment.probationEndDate) < today })),
    birthdays: active
      .filter((u) => u.profile?.dateOfBirth)
      .map((u) => ref(u, { date: isoDate(u.profile.dateOfBirth).slice(5), inDays: daysUntilYearly(today, isoDate(u.profile.dateOfBirth)) }))
      .filter((x) => x.inDays <= 30)
      .sort((a, b) => a.inDays - b.inDays),
    anniversaries: active
      .filter((u) => joined(u) && joined(u) < today)
      .map((u) => {
        const inDays = daysUntilYearly(today, joined(u))
        const years = Number(addDays(today, inDays).slice(0, 4)) - Number(joined(u).slice(0, 4))
        return ref(u, { date: joined(u).slice(5), inDays, years })
      })
      .filter((x) => x.inDays <= 30 && x.years >= 1)
      .sort((a, b) => a.inDays - b.inDays),
    checklists: checklists.map((c) => ({
      id: c.id,
      kind: c.kind,
      user: c.user,
      anchorDate: isoDate(c.anchorDate),
      done: c.tasks.filter((t) => t.doneAt).length,
      total: c.tasks.length,
      overdue: c.tasks.filter((t) => !t.doneAt && t.dueDate && isoDate(t.dueDate) < today).length,
    })),
    needsAttention: active
      .map((u) => ({ ...ref(u), missing: missingOf(u) }))
      .filter((x) => x.missing.length)
      .slice(0, 20),
  }
}
