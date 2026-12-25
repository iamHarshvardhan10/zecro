import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { fillFields } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import * as documentService from './document.service.js'
import { holidaysBetween } from './holiday.service.js'
import {
  DEFAULT_SETTINGS,
  amountInWords,
  lossOfPay,
  money,
  monthLabel,
  rulesFor,
  salarySlip,
} from './payrollCalc.js'

// Payroll: monthly salary slips.
//
// The organization lists its salary components and rules (PayrollSettings), HR sets each member's
// monthly amounts (EmployeeSalary), and for a month every member's slip is worked out from those
// plus their approved leave and attendance (see payrollCalc.js). Generating a slip fills the
// organization's salary-slip template into a Document that HR can still edit, then send to the member
// (PDF + Word). A slip already generated can be sent as it is.
//
// Who can do what:
//   every member      sees and downloads their own sent slips (My payslips)
//   payroll.view      sees everyone's salaries, the monthly run and every slip
//   payroll.manage    sets salaries and rules, generates, sends and deletes slips

// Template fields a slip fills in (besides each component's key). Components can't use these keys.
export const PAYROLL_FIELDS = [
  ['month', 'Pay period'],
  ['employee_name', 'Employee name'],
  ['employee_email', 'Employee email'],
  ['employee_id', 'Employee ID'],
  ['designation', 'Designation'],
  ['department', 'Department'],
  ['date_of_joining', 'Date of joining'],
  ['pan', 'PAN'],
  ['bank_name', 'Bank name'],
  ['bank_account', 'Bank account'],
  ['working_days', 'Working days'],
  ['paid_days', 'Paid days'],
  ['days_worked', 'Days worked'],
  ['lop_days', 'Loss of pay days'],
  ['lop_amount', 'Loss of pay amount'],
  ['gross_earnings', 'Gross earnings'],
  ['total_deductions', 'Total deductions'],
  ['net_pay', 'Net pay'],
  ['net_pay_words', 'Net pay in words'],
  ['salary_table', 'Salary table (earnings & deductions)'],
]
export const RESERVED_KEYS = new Set([...PAYROLL_FIELDS.map(([k]) => k), 'page', 'numpages', 'today'])

const num = (d) => (d == null ? 0 : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const longDate = (d) =>
  d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''
const dayIn = (tz, at = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)

// ---------- Settings ----------

const loadSettings = async (organizationId) => {
  const row = await prisma.payrollSettings.findUnique({
    where: { organizationId },
    include: { template: { select: { id: true, name: true } } },
  })
  if (!row) return { ...DEFAULT_SETTINGS, template: null }
  return {
    components: row.components,
    paidLeaveTypes: row.paidLeaveTypes,
    countAbsences: row.countAbsences,
    halfDayHours: num(row.halfDayHours),
    weeklyOff: row.weeklyOff,
    sandwichRule: row.sandwichRule,
    templateId: row.template?.id ?? null,
    template: row.template,
  }
}

/** A member's weekly off: their own (set on their salary) or else the organization's. */
export const weeklyOffOf = async (organizationId, userId) => {
  const [own, org] = await Promise.all([
    prisma.employeeSalary.findUnique({ where: { userId }, select: { weeklyOff: true, organizationId: true } }),
    prisma.payrollSettings.findUnique({ where: { organizationId }, select: { weeklyOff: true } }),
  ])
  if (own?.organizationId === organizationId && own.weeklyOff) return own.weeklyOff
  return org?.weeklyOff ?? DEFAULT_SETTINGS.weeklyOff
}

/**
 * Each member's monthly salary cost from their salary set-up (gross earnings, no loss of pay),
 * keyed by user id. Finance uses it for project costs in months without a generated slip.
 */
export const monthlyGrossByUser = async (organizationId) => {
  const [settings, salaries] = await Promise.all([
    loadSettings(organizationId),
    prisma.employeeSalary.findMany({ where: { organizationId }, select: { userId: true, amounts: true } }),
  ])
  return new Map(salaries.map((s) => [s.userId, salarySlip({ components: settings.components, amounts: s.amounts, lop: { days: 0 } }).grossEarnings]))
}

export const getSettings = async (req) => {
  const settings = await loadSettings(req.orgId)
  // Until one is chosen, suggest the organization's salary-slip template.
  const suggested = settings.template
    ? null
    : await prisma.documentTemplate.findFirst({
        where: { organizationId: req.orgId, category: 'salary_slip' },
        select: { id: true, name: true },
        orderBy: { updatedAt: 'desc' },
      })
  return { ...settings, suggestedTemplate: suggested, fields: PAYROLL_FIELDS.map(([key, label]) => ({ key, label })) }
}

export const updateSettings = async (req, data) => {
  if (data.templateId) {
    const template = await prisma.documentTemplate.findFirst({ where: { id: data.templateId, organizationId: req.orgId } })
    if (!template) throw new ApiError(400, 'That template no longer exists')
  }
  const current = await loadSettings(req.orgId)
  const next = {
    components: data.components ?? current.components,
    paidLeaveTypes: data.paidLeaveTypes ?? current.paidLeaveTypes,
    countAbsences: data.countAbsences ?? current.countAbsences,
    halfDayHours: data.halfDayHours ?? current.halfDayHours,
    weeklyOff: data.weeklyOff ?? current.weeklyOff,
    sandwichRule: data.sandwichRule ?? current.sandwichRule,
    templateId: data.templateId !== undefined ? data.templateId : current.templateId,
  }
  await prisma.payrollSettings.upsert({
    where: { organizationId: req.orgId },
    create: { ...next, organizationId: req.orgId },
    update: next,
  })
  return getSettings(req)
}

// ---------- Salaries ----------

const memberSelect = {
  id: true,
  name: true,
  email: true,
  profile: { select: { designation: true, department: true, dateOfJoining: true } },
  salary: true,
  employment: { select: { lastWorkingDay: true } },
}

// workedSince: also members whose login is off but whose last working day is on or after this date,
// so their final month can still be paid.
const listMembers = (organizationId, { userIds, workedSince } = {}) =>
  prisma.user.findMany({
    where: {
      organizationId,
      OR: [{ isActive: true }, ...(workedSince ? [{ employment: { lastWorkingDay: { gte: workedSince } } }] : [])],
      ...(userIds ? { id: { in: userIds } } : {}),
    },
    select: memberSelect,
    orderBy: { name: 'asc' },
  })

const memberRef = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  designation: u.profile?.designation ?? null,
  department: u.profile?.department ?? null,
  dateOfJoining: isoDate(u.profile?.dateOfJoining),
})

const salaryOf = (s) =>
  s
    ? {
        amounts: s.amounts ?? {},
        employeeCode: s.employeeCode,
        pan: s.pan,
        bankName: s.bankName,
        bankAccount: s.bankAccount,
        // The member's own payroll rules; null = the organization's.
        rules: {
          weeklyOff: s.weeklyOff ?? null,
          countAbsences: s.countAbsences ?? null,
          halfDayHours: s.halfDayHours == null ? null : num(s.halfDayHours),
          sandwichRule: s.sandwichRule ?? null,
        },
        updatedAt: s.updatedAt,
      }
    : null

export const listSalaries = async (req) => {
  const [settings, members] = await Promise.all([loadSettings(req.orgId), listMembers(req.orgId)])
  return members.map((m) => {
    const slip = m.salary
      ? salarySlip({ components: settings.components, amounts: m.salary.amounts, lop: { days: 0 } })
      : null
    return {
      member: memberRef(m),
      salary: salaryOf(m.salary),
      monthly: slip ? { gross: slip.grossEarnings, deductions: slip.totalDeductions, net: slip.netPay } : null,
    }
  })
}

export const setSalary = async (req, userId, data) => {
  const user = await prisma.user.findFirst({ where: { id: userId, organizationId: req.orgId }, select: { id: true, name: true } })
  if (!user) throw new ApiError(404, 'Member not found')
  const { components } = await loadSettings(req.orgId)
  const keys = new Set(components.map((c) => c.key))
  const amounts = Object.fromEntries(Object.entries(data.amounts ?? {}).filter(([k]) => keys.has(k)))
  const fields = {
    amounts,
    employeeCode: data.employeeCode ?? null,
    pan: data.pan ?? null,
    bankName: data.bankName ?? null,
    bankAccount: data.bankAccount ?? null,
    weeklyOff: data.rules?.weeklyOff ?? null,
    countAbsences: data.rules?.countAbsences ?? null,
    halfDayHours: data.rules?.halfDayHours ?? null,
    sandwichRule: data.rules?.sandwichRule ?? null,
  }
  const salary = await prisma.employeeSalary.upsert({
    where: { userId },
    create: { ...fields, userId, organizationId: req.orgId },
    update: fields,
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'updated the salary of', target: user.name })
  return salaryOf(salary)
}

// ---------- Monthly calculation ----------

/** Everything needed to work out slips for some members in one month. */
const loadMonth = async (req, year, month, userIds) => {
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 0))
  const [settings, org, allMembers, leaves, attendance, firstCheckIn, payslips, holidays] = await Promise.all([
    loadSettings(req.orgId),
    prisma.organization.findUnique({ where: { id: req.orgId } }),
    listMembers(req.orgId, { userIds, workedSince: start }),
    prisma.leaveRequest.findMany({
      where: { organizationId: req.orgId, status: 'approved', from: { lte: end }, to: { gte: start }, ...(userIds ? { userId: { in: userIds } } : {}) },
      select: { userId: true, type: true, duration: true, from: true, to: true },
    }),
    prisma.attendanceRecord.findMany({
      where: { organizationId: req.orgId, date: { gte: start, lte: end }, ...(userIds ? { userId: { in: userIds } } : {}) },
      select: { userId: true, date: true, checkInAt: true, checkOutAt: true },
    }),
    prisma.attendanceRecord.aggregate({ where: { organizationId: req.orgId }, _min: { date: true } }),
    prisma.payslip.findMany({
      where: { organizationId: req.orgId, year, month, ...(userIds ? { userId: { in: userIds } } : {}) },
    }),
    holidaysBetween(req.orgId, isoDate(start), isoDate(end)),
  ])
  const slips = new Map(payslips.map((p) => [p.userId, p]))
  return {
    year,
    month,
    settings,
    org,
    // Not those who left before the month, unless a slip was already made for them.
    members: allMembers.filter((m) => !m.employment?.lastWorkingDay || m.employment.lastWorkingDay >= start || slips.has(m.id)),
    leaves,
    attendance,
    payslips: slips,
    today: dayIn(org.timeZone),
    trackingFrom: isoDate(firstCheckIn._min.date),
    holidays,
  }
}

const computeFor = (ctx, member) => {
  if (!member.salary) return null
  const attendance = new Map(
    ctx.attendance
      .filter((a) => a.userId === member.id)
      .map((a) => [
        isoDate(a.date),
        { workedMinutes: a.checkOutAt ? Math.round((a.checkOutAt - a.checkInAt) / 60000) : null },
      ]),
  )
  const leaves = ctx.leaves
    .filter((l) => l.userId === member.id)
    .map((l) => ({ type: l.type, duration: l.duration, from: isoDate(l.from), to: isoDate(l.to) }))
  const lop = lossOfPay({
    year: ctx.year,
    month: ctx.month,
    leaves,
    attendance,
    settings: rulesFor(ctx.settings, member.salary),
    today: ctx.today,
    trackingFrom: ctx.trackingFrom,
    joinedOn: isoDate(member.profile?.dateOfJoining),
    leftOn: isoDate(member.employment?.lastWorkingDay),
    holidays: ctx.holidays,
  })
  return salarySlip({ components: ctx.settings.components, amounts: member.salary.amounts, lop })
}

const payslipRef = (p, preview) =>
  p
    ? {
        id: p.id,
        status: p.status,
        documentId: p.documentId,
        grossEarnings: num(p.grossEarnings),
        totalDeductions: num(p.totalDeductions),
        netPay: num(p.netPay),
        lopDays: num(p.lopDays),
        sentAt: p.sentAt,
        updatedAt: p.updatedAt,
        // Leave, attendance or the salary changed since it was generated.
        outdated:
          !!preview &&
          (preview.grossEarnings !== num(p.grossEarnings) ||
            preview.totalDeductions !== num(p.totalDeductions) ||
            preview.netPay !== num(p.netPay) ||
            preview.lopDays !== num(p.lopDays)),
      }
    : null

/** Every member's figures for a month, with their slip if one was generated. */
export const run = async (req, { year, month }) => {
  const ctx = await loadMonth(req, year, month)
  return {
    year,
    month,
    label: monthLabel(year, month),
    template: ctx.settings.template,
    rows: ctx.members.map((m) => {
      const preview = computeFor(ctx, m)
      return { member: memberRef(m), preview, payslip: payslipRef(ctx.payslips.get(m.id), preview) }
    }),
  }
}

// ---------- Generating ----------

const cell = (html, style = '') => `<td${style ? ` style="${style}"` : ''}><p>${html}</p></td>`
const right = (html, bold = false) => `<p style="text-align: right">${bold ? `<strong>${html}</strong>` : html}</p>`
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** The salary_table field: earnings beside deductions (loss of pay included), with totals. */
const salaryTable = (slip) => {
  const deductions = [
    ...slip.deductions,
    ...(slip.lopAmount ? [{ label: `Loss of pay (${slip.lopDays} day${slip.lopDays === 1 ? '' : 's'})`, amount: slip.lopAmount }] : []),
  ]
  const rows = Math.max(slip.earnings.length, deductions.length)
  const shade = 'background-color: #eef2f7'
  let html = `<table><tbody><tr><th><p>Earnings</p></th><th>${right('Amount (₹)')}</th><th><p>Deductions</p></th><th>${right('Amount (₹)')}</th></tr>`
  for (let i = 0; i < rows; i++) {
    const e = slip.earnings[i]
    const d = deductions[i]
    html += `<tr>${cell(e ? esc(e.label) : '')}<td>${e ? right(money(e.amount)) : '<p></p>'}</td>${cell(d ? esc(d.label) : '')}<td>${d ? right(money(d.amount)) : '<p></p>'}</td></tr>`
  }
  html += `<tr>${cell('<strong>Gross earnings</strong>', shade)}<td style="${shade}">${right(money(slip.grossEarnings), true)}</td>${cell('<strong>Total deductions</strong>', shade)}<td style="${shade}">${right(money(slip.totalDeductions), true)}</td></tr>`
  return `${html}</tbody></table>`
}

const slipValues = (ctx, member, slip, sender) => {
  const org = ctx.org
  const s = member.salary ?? {}
  const values = {
    'org.name': org.name,
    'org.address': org.address ?? '',
    'org.phone': org.phone ?? '',
    'org.website': org.website ?? '',
    'sender.name': sender.name,
    'sender.email': sender.email,
    today: longDate(new Date(`${ctx.today}T00:00:00Z`)),
    month: monthLabel(ctx.year, ctx.month),
    employee_name: member.name,
    employee_email: member.email,
    employee_id: s.employeeCode ?? '',
    designation: member.profile?.designation ?? '',
    department: member.profile?.department ?? '',
    date_of_joining: longDate(member.profile?.dateOfJoining),
    pan: s.pan ?? '',
    bank_name: s.bankName ?? '',
    bank_account: s.bankAccount ?? '',
    working_days: String(slip.workingDays),
    paid_days: String(slip.paidDays),
    days_worked: String(slip.paidDays),
    lop_days: String(slip.lopDays),
    lop_amount: money(slip.lopAmount),
    gross_earnings: money(slip.grossEarnings),
    total_deductions: money(slip.totalDeductions),
    net_pay: money(slip.netPay),
    net_pay_words: amountInWords(slip.netPay),
  }
  for (const line of [...slip.earnings, ...slip.deductions]) values[line.key] = money(line.amount)
  return values
}

/** Works out a member's slip for the month and (re)writes its document from the template. */
export const generate = async (req, { userId, year, month }) => {
  const ctx = await loadMonth(req, year, month, [userId])
  const member = ctx.members[0]
  if (!member) throw new ApiError(404, 'Member not found, or they left before this month')
  const slip = computeFor(ctx, member)
  if (!slip) throw new ApiError(400, `Set ${member.name}’s salary first`)
  if (!ctx.settings.templateId) throw new ApiError(400, 'Choose the salary slip template in Payroll settings first')
  const template = await prisma.documentTemplate.findFirst({ where: { id: ctx.settings.templateId, organizationId: req.orgId } })
  if (!template) throw new ApiError(400, 'The salary slip template was deleted. Choose another in Payroll settings.')

  const values = slipValues(ctx, member, slip, req.user)
  const blocks = { salary_table: salaryTable(slip) }
  const label = monthLabel(year, month)
  const body = {
    title: `Salary slip – ${member.name} – ${label}`.slice(0, 150),
    category: 'salary_slip',
    templateId: template.id,
    content: fillFields(template.content, values, blocks),
    header: fillFields(template.header, values, blocks),
    footer: fillFields(template.footer, values, blocks),
    page: template.page,
    fields: template.fields,
    status: 'draft',
  }
  const figures = {
    grossEarnings: slip.grossEarnings,
    totalDeductions: slip.totalDeductions,
    netPay: slip.netPay,
    lopDays: slip.lopDays,
    lopAmount: slip.lopAmount,
    breakdown: {
      earnings: slip.earnings,
      deductions: slip.deductions,
      workingDays: slip.workingDays,
      paidDays: slip.paidDays,
      dayRate: slip.dayRate,
      lop: slip.lop,
    },
    status: 'draft',
    generatedById: req.user.id,
  }

  const existing = ctx.payslips.get(userId)
  const payslip = await prisma.$transaction(async (tx) => {
    const doc = existing?.documentId
      ? await tx.document.update({ where: { id: existing.documentId }, data: body })
      : await tx.document.create({ data: { ...body, organizationId: req.orgId, createdById: req.user.id } })
    return existing
      ? tx.payslip.update({ where: { id: existing.id }, data: { ...figures, documentId: doc.id } })
      : tx.payslip.create({ data: { ...figures, documentId: doc.id, organizationId: req.orgId, userId, year, month } })
  })
  return { member: memberRef(member), preview: slip, payslip: payslipRef(payslip, slip) }
}

// ---------- Sending ----------

const findPayslip = async (req, id) => {
  const payslip = await prisma.payslip.findFirst({
    where: { id, organizationId: req.orgId },
    include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
  })
  if (!payslip) throw new ApiError(404, 'Salary slip not found')
  return payslip
}

/** Emails a generated slip, as it is now, to the member (PDF + Word). */
export const send = async (req, id, { message, cc }) => {
  const payslip = await findPayslip(req, id)
  if (!payslip.documentId) throw new ApiError(400, 'This slip’s document was deleted. Generate it again first.')
  const label = monthLabel(payslip.year, payslip.month)
  const firstName = payslip.user.name.split(' ')[0]
  const result = await documentService.send(req, payslip.documentId, {
    to: [payslip.user.email],
    cc: cc ?? [],
    subject: `Salary slip for ${label} · ${req.org.name}`,
    message:
      message ||
      `Hi ${firstName},\n\nPlease find attached your salary slip for ${label}.\n\nRegards,\n${req.user.name}\n${req.org.name}`,
    formats: ['pdf', 'docx'],
  })
  const updated = result.delivered
    ? await prisma.payslip.update({ where: { id }, data: { status: 'sent', sentAt: new Date() } })
    : payslip
  return { delivered: result.delivered, message: result.message, payslip: payslipRef(updated, null) }
}

export const remove = async (req, id) => {
  const payslip = await findPayslip(req, id)
  await prisma.$transaction([
    prisma.payslip.delete({ where: { id } }),
    ...(payslip.documentId ? [prisma.document.delete({ where: { id: payslip.documentId } })] : []),
  ])
}

// ---------- A member's own slips ----------

export const mine = async (req) => {
  const slips = await prisma.payslip.findMany({
    where: { organizationId: req.orgId, userId: req.user.id, status: 'sent' },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  })
  return slips.map((p) => ({
    id: p.id,
    year: p.year,
    month: p.month,
    label: monthLabel(p.year, p.month),
    grossEarnings: num(p.grossEarnings),
    totalDeductions: num(p.totalDeductions),
    netPay: num(p.netPay),
    lopDays: num(p.lopDays),
    sentAt: p.sentAt,
  }))
}

/** PDF / Word of a slip: payroll.view, or the member it belongs to once it was sent. */
export const exportFile = async (req, id, format) => {
  const payslip = await findPayslip(req, id)
  const allowed = req.permissions.has('payroll.view') || (payslip.userId === req.user.id && payslip.status === 'sent')
  if (!allowed) throw new ApiError(404, 'Salary slip not found')
  const doc = payslip.documentId ? await prisma.document.findUnique({ where: { id: payslip.documentId } }) : null
  if (!doc) throw new ApiError(404, 'This slip’s document was deleted')
  return documentService.renderFile(doc, format)
}
