import prisma from '../libs/prisma.js'
import * as attendanceService from './attendance.service.js'
import * as crmService from './crm.service.js'
import { holidayOn } from './holiday.service.js'
import * as hrService from './hr.service.js'
import * as inventoryService from './inventory.service.js'
import { balanceOf as invoiceBalance, round2 } from './invoiceCalc.js'
import { balanceOf as leaveBalance } from './leave.service.js'
import * as payrollService from './payroll.service.js'
import { monthLabel } from './payrollCalc.js'

// The Overview page (/dashboard), put together for whoever opens it.
//
// Roles are custom, so the page follows permissions, not role names: every section below is
// included only when the member holds the permission the matching module needs, and shows only
// what that module would show them (their own CRM records without crm.all, and so on).
//
//   me          everyone          today's attendance, my open tasks, leave balance, latest payslip,
//                                 my assets, my projects (projects.view), my follow-ups (crm.view)
//   approvals   leaves.approve    leave requests waiting for a decision
//   team        attendance.view / tasks.manage (for people who lead others) / projects.manage
//                                 who is in today, the team's tasks today, projects running late
//   people      hr.view           headcount, probation reviews, joiners and leavers, celebrations
//   sales       crm.manage        pipeline; proposals awaiting a reply (proposals.view)
//   finance     invoices.view     receivables and overdue invoices
//   inventory   inventory.view    items to reorder, open purchase orders
//   payroll     payroll.view      last month's salary slips
//   activity    members.manage    the organization's recent activity
//
// A section that fails is left out (and logged) so one module can't take the whole page down.

const DAY_MS = 24 * 60 * 60 * 1000
const num = (d) => (d == null ? 0 : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const addDays = (iso, n) => isoDate(new Date(toDbDate(iso).getTime() + n * DAY_MS))
const person = (u) => (u ? { id: u.id, name: u.name } : null)
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 }

const safe = async (name, fn) => {
  try {
    return await fn()
  } catch (err) {
    console.error(`[overview] ${name} failed:`, err.message)
    return null
  }
}

// ---------- Me ----------

const myAttendance = async (req, today) => {
  const [record, networks, leave, holiday] = await Promise.all([
    prisma.attendanceRecord.findUnique({ where: { userId_date: { userId: req.user.id, date: toDbDate(today) } } }),
    prisma.officeNetwork.count({ where: { organizationId: req.orgId } }),
    prisma.leaveRequest.findFirst({
      where: { userId: req.user.id, status: 'approved', from: { lte: toDbDate(today) }, to: { gte: toDbDate(today) } },
      select: { type: true, duration: true, halfDayPeriod: true },
    }),
    holidayOn(req.orgId, today),
  ])
  return {
    configured: networks > 0,
    checkInAt: record?.checkInAt ?? null,
    checkOutAt: record?.checkOutAt ?? null,
    leaveToday: leave,
    holidayToday: holiday,
  }
}

// Open tasks on today's board (unfinished work from earlier days counts, as it carries forward)
// and what was finished today.
const openTasksWhere = (req, today) => ({
  organizationId: req.orgId,
  assigneeId: req.user.id,
  status: { not: 'done' },
  OR: [{ dueDate: { lte: toDbDate(today) } }, { dueDate: null }],
})

const myTasks = async (req, today) => {
  const day = toDbDate(today)
  const [open, doneToday] = await Promise.all([
    prisma.task.findMany({
      where: openTasksWhere(req, today),
      include: { project: { select: { id: true, name: true } } },
    }),
    prisma.task.count({ where: { organizationId: req.orgId, assigneeId: req.user.id, status: 'done', dueDate: day } }),
  ])
  const rows = open
    .map((t) => {
      const planned = t.plannedDate ?? t.dueDate
      return {
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        project: t.project,
        pendingDays: planned ? Math.max(0, Math.round((day.getTime() - planned.getTime()) / DAY_MS)) : 0,
      }
    })
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.pendingDays - a.pendingDays)
  return {
    open: rows.length,
    inProgress: rows.filter((t) => t.status === 'in_progress' || t.status === 'review').length,
    carriedOver: rows.filter((t) => t.pendingDays > 0).length,
    doneToday,
    items: rows.slice(0, 6),
  }
}

const myLeave = async (req, today) => {
  const [balance, upcoming] = await Promise.all([
    leaveBalance(req.orgId, req.user.id, Number(today.slice(0, 4))),
    prisma.leaveRequest.findMany({
      where: { userId: req.user.id, status: { in: ['pending', 'approved'] }, to: { gte: toDbDate(today) } },
      orderBy: { from: 'asc' },
      take: 3,
    }),
  ])
  return {
    balance,
    upcoming: upcoming.map((l) => ({
      id: l.id,
      type: l.type,
      status: l.status,
      from: isoDate(l.from),
      to: isoDate(l.to),
      days: num(l.days),
      halfDay: l.duration === 'half_day',
    })),
  }
}

const myProjects = async (req) => {
  const projects = await prisma.project.findMany({
    where: {
      organizationId: req.orgId,
      status: { not: 'completed' },
      OR: [{ leadId: req.user.id }, { team: { some: { id: req.user.id } } }],
    },
    include: { client: { select: { id: true, name: true } } },
    orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }],
    take: 5,
  })
  const today = new Date().toISOString().slice(0, 10)
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    client: p.client,
    status: p.status,
    progress: p.progress,
    dueDate: isoDate(p.dueDate),
    isLead: p.leadId === req.user.id,
    isOverdue: !!p.dueDate && isoDate(p.dueDate) < today,
  }))
}

const myFollowUps = async (req) => {
  const endOfToday = new Date()
  endOfToday.setHours(23, 59, 59, 999)
  const rows = await prisma.crmActivity.findMany({
    where: { organizationId: req.orgId, assigneeId: req.user.id, doneAt: null, dueAt: { not: null } },
    include: { client: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
    orderBy: { dueAt: 'asc' },
  })
  const now = new Date()
  return {
    total: rows.length,
    overdue: rows.filter((r) => r.dueAt < now).length,
    dueToday: rows.filter((r) => r.dueAt <= endOfToday).length,
    items: rows.slice(0, 5).map((r) => ({
      id: r.id,
      type: r.type,
      subject: r.subject,
      dueAt: r.dueAt,
      overdue: r.dueAt < now,
      client: r.client,
      deal: r.deal,
    })),
  }
}

const me = async (req, today) => {
  const has = (p) => req.permissions.has(p)
  const [attendance, tasks, leave, payslips, assets, projects, followUps] = await Promise.all([
    safe('attendance', () => myAttendance(req, today)),
    safe('tasks', () => myTasks(req, today)),
    safe('leave', () => myLeave(req, today)),
    safe('payslip', () => payrollService.mine(req)),
    safe('assets', () => prisma.inventoryAsset.count({ where: { organizationId: req.orgId, assignedToId: req.user.id } })),
    has('projects.view') ? safe('projects', () => myProjects(req)) : null,
    has('crm.view') ? safe('follow-ups', () => myFollowUps(req)) : null,
  ])
  return {
    attendance,
    tasks,
    leave,
    latestPayslip: payslips?.[0] ?? null,
    assets,
    projects,
    // Someone who only looks at the CRM sees follow-ups only when they have some.
    followUps: followUps && (has('crm.manage') || followUps.total) ? followUps : null,
  }
}

// ---------- Approvals ----------

const approvals = async (req) => {
  const where = { organizationId: req.orgId, status: 'pending', userId: { not: req.user.id } }
  const [count, requests] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({ where, include: { user: true }, orderBy: { from: 'asc' }, take: 5 }),
  ])
  return {
    pendingLeaves: count,
    leaves: requests.map((r) => ({
      id: r.id,
      user: person(r.user),
      type: r.type,
      from: isoDate(r.from),
      to: isoDate(r.to),
      days: num(r.days),
      halfDay: r.duration === 'half_day',
      reason: r.reason,
      createdAt: r.createdAt,
    })),
  }
}

// ---------- Team ----------

const teamTasks = async (req, today) => {
  const day = toDbDate(today)
  const [members, tasks] = await Promise.all([
    prisma.user.findMany({ where: { organizationId: req.orgId, isActive: true }, select: { id: true, name: true } }),
    prisma.task.findMany({
      where: {
        organizationId: req.orgId,
        assigneeId: { not: null },
        OR: [{ status: { not: 'done' }, dueDate: { lte: day } }, { status: 'done', dueDate: day }],
      },
      select: { assigneeId: true, status: true, priority: true },
    }),
  ])
  const byMember = new Map(members.map((m) => [m.id, { member: m, open: 0, done: 0, urgent: 0 }]))
  for (const t of tasks) {
    const row = byMember.get(t.assigneeId)
    if (!row) continue
    if (t.status === 'done') row.done += 1
    else {
      row.open += 1
      if (t.priority === 'urgent' || t.priority === 'high') row.urgent += 1
    }
  }
  const rows = [...byMember.values()]
  return {
    open: rows.reduce((s, r) => s + r.open, 0),
    done: rows.reduce((s, r) => s + r.done, 0),
    withoutTasks: rows.filter((r) => !r.open && !r.done).length,
    members: rows
      .filter((r) => r.open || r.done)
      .sort((a, b) => b.open - a.open || a.member.name.localeCompare(b.member.name))
      .slice(0, 8),
  }
}

const projectsAtRisk = async (req, today) => {
  const projects = await prisma.project.findMany({
    where: { organizationId: req.orgId, status: { in: ['planning', 'active', 'on_hold'] }, dueDate: { lte: toDbDate(addDays(today, 7)) } },
    include: { lead: { select: { id: true, name: true } }, client: { select: { id: true, name: true } } },
    orderBy: { dueDate: 'asc' },
    take: 5,
  })
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    client: p.client,
    lead: p.lead,
    status: p.status,
    progress: p.progress,
    dueDate: isoDate(p.dueDate),
    isOverdue: isoDate(p.dueDate) < today,
  }))
}

const teamAttendance = async (req) => {
  const day = await attendanceService.teamDay(req)
  return {
    summary: day.summary,
    notIn: day.members.filter((m) => m.status === 'absent').slice(0, 8).map((m) => m.member),
  }
}

const team = async (req, today) => {
  const has = (p) => req.permissions.has(p)
  // Employees can manage their own tasks too (tasks.manage), so the team's progress is shown only to
  // people who lead others: leave approvers, HR and project managers.
  const leadsPeople = has('leaves.approve') || has('hr.view') || has('projects.manage')
  const [attendance, tasks, projects] = await Promise.all([
    has('attendance.view') ? safe('team attendance', () => teamAttendance(req)) : null,
    has('tasks.manage') && leadsPeople ? safe('team tasks', () => teamTasks(req, today)) : null,
    has('projects.view') && has('projects.manage') ? safe('projects at risk', () => projectsAtRisk(req, today)) : null,
  ])
  return attendance || tasks || projects ? { attendance, tasks, projects } : null
}

// ---------- People (HR) ----------

const people = async (req) => {
  const d = await hrService.dashboard(req)
  return {
    stats: d.stats,
    probationDue: d.probationDue.slice(0, 5),
    upcomingJoiners: d.upcomingJoiners.slice(0, 5),
    leaving: d.leaving.slice(0, 5),
    onLeaveToday: d.onLeaveToday,
    celebrations: [
      ...d.birthdays.filter((b) => b.inDays <= 14).map((b) => ({ ...b, kind: 'birthday' })),
      ...d.anniversaries.filter((a) => a.inDays <= 14).map((a) => ({ ...a, kind: 'anniversary' })),
    ]
      .sort((a, b) => a.inDays - b.inDays)
      .slice(0, 6),
    openChecklists: d.checklists.length,
  }
}

// ---------- Sales ----------

const proposals = async (req, today) => {
  const scope = req.permissions.has('crm.all') ? {} : { OR: [{ ownerId: req.user.id }, { client: { ownerId: req.user.id } }] }
  const open = await prisma.proposal.findMany({
    where: { organizationId: req.orgId, status: { in: ['sent', 'viewed'] }, ...scope },
    include: { client: { select: { id: true, name: true } } },
    orderBy: [{ validUntil: { sort: 'asc', nulls: 'last' } }],
  })
  const soon = addDays(today, 7)
  return {
    awaiting: open.length,
    awaitingValue: round2(open.reduce((s, p) => s + num(p.value), 0)),
    viewed: open.filter((p) => p.status === 'viewed').length,
    expiringSoon: open
      .filter((p) => p.validUntil && isoDate(p.validUntil) <= soon)
      .slice(0, 5)
      .map((p) => ({
        id: p.id,
        number: p.number,
        title: p.title,
        client: p.client,
        value: num(p.value),
        status: p.status,
        validUntil: isoDate(p.validUntil),
        expired: isoDate(p.validUntil) < today,
      })),
  }
}

const sales = async (req, today) => {
  const [pipeline, proposalSummary] = await Promise.all([
    crmService.overview(req),
    req.permissions.has('proposals.view') ? safe('proposals', () => proposals(req, today)) : null,
  ])
  return { pipeline, proposals: proposalSummary }
}

// ---------- Finance ----------

const finance = async (req) => {
  const todayUtc = new Date().toISOString().slice(0, 10)
  const monthStart = `${todayUtc.slice(0, 7)}-01`
  const [issued, payments, drafts] = await Promise.all([
    prisma.invoice.findMany({
      where: { organizationId: req.orgId, status: { in: ['sent', 'partially_paid'] } },
      select: {
        id: true, number: true, title: true, dueDate: true, total: true, amountPaid: true, tdsTotal: true, creditedTotal: true,
        client: { select: { id: true, name: true } },
      },
    }),
    prisma.invoicePayment.aggregate({
      where: { organizationId: req.orgId, date: { gte: toDbDate(monthStart) } },
      _sum: { amount: true, tds: true },
    }),
    prisma.invoice.count({ where: { organizationId: req.orgId, status: 'draft' } }),
  ])
  const open = issued
    .map((i) => ({ ...i, balance: Math.max(0, invoiceBalance(i)), due: isoDate(i.dueDate) }))
    .filter((i) => i.balance > 0.005)
  const overdue = open.filter((i) => i.due < todayUtc).sort((a, b) => a.due.localeCompare(b.due))
  return {
    outstanding: round2(open.reduce((s, i) => s + i.balance, 0)),
    overdue: round2(overdue.reduce((s, i) => s + i.balance, 0)),
    overdueCount: overdue.length,
    receivedThisMonth: round2(num(payments._sum.amount) + num(payments._sum.tds)),
    drafts,
    overdueInvoices: overdue.slice(0, 5).map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title,
      client: i.client,
      dueDate: i.due,
      balance: i.balance,
      daysOverdue: Math.round((Date.now() - i.dueDate.getTime()) / DAY_MS),
    })),
  }
}

// ---------- Inventory ----------

const inventory = async (req) => {
  const o = await inventoryService.overview(req)
  return {
    stats: o.stats,
    reorder: o.reorder.slice(0, 5).map((i) => ({ id: i.id, name: i.name, unit: i.unit, onHand: i.onHand, reorderLevel: i.reorderLevel, status: i.status })),
  }
}

// ---------- Payroll ----------

// Slips are made after a month ends, so this looks at last month.
const payroll = async (req, today) => {
  const [y, m] = today.split('-').map(Number)
  const year = m === 1 ? y - 1 : y
  const month = m === 1 ? 12 : m - 1
  const [employees, slips] = await Promise.all([
    prisma.employeeSalary.count({ where: { organizationId: req.orgId, user: { isActive: true } } }),
    prisma.payslip.groupBy({ by: ['status'], where: { organizationId: req.orgId, year, month }, _count: true }),
  ])
  const count = (s) => slips.find((x) => x.status === s)?._count ?? 0
  return { year, month, label: monthLabel(year, month), employees, generated: count('draft') + count('sent'), sent: count('sent') }
}

// ---------- Activity ----------

const activity = async (req) => {
  const rows = await prisma.activity.findMany({
    where: { organizationId: req.orgId },
    include: { actor: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 8,
  })
  return rows.map((a) => ({ id: a.id, actor: person(a.actor), action: a.action, target: a.target, createdAt: a.createdAt }))
}

// ---------- Sidebar ----------

// Issued invoices past their due date with money still to come in.
const overdueInvoices = async (req, today) => {
  const late = await prisma.invoice.findMany({
    where: { organizationId: req.orgId, status: { in: ['sent', 'partially_paid'] }, dueDate: { lt: toDbDate(today) } },
    select: { total: true, amountPaid: true, tdsTotal: true, creditedTotal: true },
  })
  return late.filter((i) => invoiceBalance(i) > 0.005).length
}

/** The counts beside Tasks (my open tasks) and Invoices (overdue ones) in the sidebar. */
export const badges = async (req) => {
  const has = (p) => req.permissions.has(p)
  const today = await hrService.orgToday(req.orgId)
  const [tasks, invoices] = await Promise.all([
    has('tasks.view') ? prisma.task.count({ where: openTasksWhere(req, today) }) : 0,
    has('invoices.view') ? overdueInvoices(req, today) : 0,
  ])
  return { tasks, invoices }
}

// ---------- Page ----------

export const overview = async (req) => {
  const has = (p) => req.permissions.has(p)
  const today = await hrService.orgToday(req.orgId)

  const [mine, approvalSection, teamSection, peopleSection, salesSection, financeSection, inventorySection, payrollSection, activitySection] =
    await Promise.all([
      me(req, today),
      has('leaves.approve') ? safe('approvals', () => approvals(req)) : null,
      team(req, today),
      has('hr.view') ? safe('people', () => people(req)) : null,
      // crm.view alone (employees) only reads the CRM; the pipeline is for people who sell.
      has('crm.view') && has('crm.manage') ? safe('sales', () => sales(req, today)) : null,
      has('invoices.view') ? safe('finance', () => finance(req)) : null,
      has('inventory.view') ? safe('inventory', () => inventory(req)) : null,
      has('payroll.view') ? safe('payroll', () => payroll(req, today)) : null,
      has('members.manage') ? safe('activity', () => activity(req)) : null,
    ])

  return {
    today,
    role: req.user.role.name,
    me: mine,
    approvals: approvalSection,
    team: teamSection,
    people: peopleSection,
    sales: salesSection,
    finance: financeSection,
    inventory: inventorySection,
    payroll: payrollSection,
    activity: activitySection,
  }
}
