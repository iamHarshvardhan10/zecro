import prisma from '../libs/prisma.js'
import { dayIn, orgTimeZone, orgToday } from './hr.service.js'
import { monthlyGrossByUser } from './payroll.service.js'

// Finance numbers, worked out from the real records (nothing is stored twice):
//
//   money in    invoices (issued, not drafts or cancelled) and the payments received on them
//   costs       approved expenses and claims, vendor bills (not cancelled), and salaries
//   salaries    each person's monthly cost (their generated salary slip's gross, else their salary
//               set-up) is split across projects by the share of their tasks completed on each
//               project that month. Time with no project tasks is overhead.
//
// Accrual basis for profit: revenue is the invoices' value before GST (less credit notes) by issue
// date; costs are before GST by expense / bill date; salaries by month. GST is reported separately.
// Cash basis for cash flow: payments in, and expenses / claim reimbursements / bill payments / net
// pay out, by the day the money moved.

const ISSUED = ['sent', 'partially_paid', 'paid']
const num = (d) => (d == null ? 0 : Number(d))
const round2 = (n) => Math.round(n * 100) / 100
const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const monthKey = (d) => d.toISOString().slice(0, 7)
const MAX_SALARY_MONTHS = 36

/** The financial year (April–March) containing a date: { from, to }. */
export const financialYear = (iso) => {
  const [y, m] = iso.split('-').map(Number)
  const start = m >= 4 ? y : y - 1
  return { from: `${start}-04-01`, to: `${start + 1}-03-31` }
}

const period = ({ from, to } = {}, today) => {
  const fy = financialYear(today)
  return { from: from ?? fy.from, to: to ?? fy.to }
}

/** Months (YYYY-MM) from `from` to `to`, not past this month, the last MAX_SALARY_MONTHS at most. */
export const monthsBetween = (from, to, today) => {
  const last = [to, today].sort()[0].slice(0, 7)
  const out = []
  let [y, m] = from.slice(0, 7).split('-').map(Number)
  while (`${y}-${String(m).padStart(2, '0')}` <= last) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m === 13) {
      m = 1
      y += 1
    }
  }
  return out.slice(-MAX_SALARY_MONTHS)
}

const monthStart = (key) => new Date(`${key}-01T00:00:00Z`)
const monthEnd = (key) => {
  const d = monthStart(key)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return new Date(d.getTime() - 1)
}

// ---------- Salaries split across projects ----------

/**
 * One row per person, month and project (projectId null = overhead):
 *   { userId, name, month, projectId, amount, tasks, totalTasks }
 */
export const salaryAllocation = async (organizationId, from, to) => {
  const months = monthsBetween(from, to, await orgToday(organizationId))
  if (!months.length) return []
  const rangeStart = monthStart(months[0])
  const rangeEnd = monthEnd(months[months.length - 1])
  const [gross, users, slips, tasks] = await Promise.all([
    monthlyGrossByUser(organizationId),
    prisma.user.findMany({
      where: { organizationId },
      select: { id: true, name: true, isActive: true, createdAt: true, profile: { select: { dateOfJoining: true } }, employment: { select: { lastWorkingDay: true } } },
    }),
    prisma.payslip.findMany({
      where: { organizationId, OR: months.map((k) => ({ year: Number(k.slice(0, 4)), month: Number(k.slice(5)) })) },
      select: { userId: true, year: true, month: true, grossEarnings: true },
    }),
    prisma.task.findMany({
      where: { organizationId, status: 'done', assigneeId: { not: null }, dueDate: { gte: rangeStart, lte: rangeEnd } },
      select: { assigneeId: true, projectId: true, dueDate: true },
    }),
  ])
  const slipOf = new Map(slips.map((s) => [`${s.userId}:${s.year}-${String(s.month).padStart(2, '0')}`, num(s.grossEarnings)]))
  const taskCount = new Map() // "user:month" -> Map(projectId|'' -> n)
  for (const t of tasks) {
    const key = `${t.assigneeId}:${monthKey(t.dueDate)}`
    if (!taskCount.has(key)) taskCount.set(key, new Map())
    const byProject = taskCount.get(key)
    byProject.set(t.projectId ?? '', (byProject.get(t.projectId ?? '') ?? 0) + 1)
  }

  const rows = []
  for (const month of months) {
    const start = monthStart(month)
    const end = monthEnd(month)
    for (const u of users) {
      let cost = slipOf.get(`${u.id}:${month}`)
      if (cost === undefined) {
        // No slip: use the salary set-up, for months the person was working here.
        const joined = u.profile?.dateOfJoining ?? u.createdAt
        const left = u.employment?.lastWorkingDay ?? (u.isActive ? null : u.createdAt)
        const working = joined <= end && (!left || left >= start)
        cost = working ? (gross.get(u.id) ?? 0) : 0
      }
      if (!cost) continue
      const byProject = taskCount.get(`${u.id}:${month}`)
      const total = byProject ? [...byProject.values()].reduce((s, n) => s + n, 0) : 0
      if (!total) {
        rows.push({ userId: u.id, name: u.name, month, projectId: null, amount: round2(cost), tasks: 0, totalTasks: 0 })
        continue
      }
      for (const [projectId, n] of byProject) {
        rows.push({ userId: u.id, name: u.name, month, projectId: projectId || null, amount: round2((cost * n) / total), tasks: n, totalTasks: total })
      }
    }
  }
  return rows
}

// ---------- Loading a period ----------

export const invoiceValue = (i) => {
  const total = num(i.total)
  const kept = total > 0 ? Math.max(0, 1 - num(i.creditedTotal) / total) : 0
  return {
    invoiced: round2(total - num(i.creditedTotal)),
    revenue: round2(num(i.taxableTotal) * kept),
    gst: round2((num(i.cgst) + num(i.sgst) + num(i.igst)) * kept),
    balance: Math.max(0, round2(total - num(i.amountPaid) - num(i.tdsTotal) - num(i.creditedTotal))),
  }
}

const loadPeriod = async (organizationId, from, to) => {
  const range = { gte: toDbDate(from), lte: toDbDate(to) }
  const [projects, invoices, payments, expenses, bills, salaries] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId },
      select: { id: true, name: true, status: true, budget: true, dueDate: true, clientId: true, client: { select: { id: true, name: true } } },
    }),
    prisma.invoice.findMany({
      where: { organizationId, status: { in: ISSUED }, issueDate: range },
      select: {
        id: true, number: true, title: true, status: true, clientId: true, projectId: true, issueDate: true, dueDate: true,
        total: true, taxableTotal: true, cgst: true, sgst: true, igst: true, creditedTotal: true, amountPaid: true, tdsTotal: true,
        client: { select: { id: true, name: true } },
      },
    }),
    prisma.invoicePayment.findMany({
      where: { organizationId, date: range },
      select: { amount: true, tds: true, date: true, invoice: { select: { clientId: true, projectId: true, client: { select: { id: true, name: true } } } } },
    }),
    prisma.expense.findMany({
      where: { organizationId, status: { in: ['approved', 'reimbursed'] }, date: range },
      select: { id: true, amount: true, gstAmount: true, total: true, date: true, category: true, clientId: true, projectId: true, kind: true, reimbursedAt: true, client: { select: { id: true, name: true } } },
    }),
    prisma.vendorBill.findMany({
      where: { organizationId, status: { not: 'cancelled' }, billDate: range },
      select: { id: true, subtotal: true, gstAmount: true, total: true, billDate: true, category: true, clientId: true, projectId: true, client: { select: { id: true, name: true } } },
    }),
    salaryAllocation(organizationId, from, to),
  ])
  return { projects, invoices, payments, expenses, bills, salaries }
}

const bucket = () => ({ invoiced: 0, revenue: 0, received: 0, outstanding: 0, expenses: 0, bills: 0, salaries: 0 })
const finish = (b) => {
  const out = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round2(v)]))
  out.costs = round2(out.expenses + out.bills + out.salaries)
  out.profit = round2(out.revenue - out.costs)
  out.margin = out.revenue > 0 ? Math.round((out.profit / out.revenue) * 1000) / 10 : null
  return out
}

/** Lifetime costs per project (for budget vs actual, whatever period is being looked at). */
const lifetimeProjectCosts = async (organizationId) => {
  const [expenses, bills] = await Promise.all([
    prisma.expense.groupBy({ by: ['projectId'], where: { organizationId, projectId: { not: null }, status: { in: ['approved', 'reimbursed'] } }, _sum: { amount: true } }),
    prisma.vendorBill.groupBy({ by: ['projectId'], where: { organizationId, projectId: { not: null }, status: { not: 'cancelled' } }, _sum: { subtotal: true } }),
  ])
  const firstTask = await prisma.task.findFirst({ where: { organizationId, projectId: { not: null }, status: 'done' }, orderBy: { dueDate: 'asc' }, select: { dueDate: true } })
  const salaries = firstTask?.dueDate ? await salaryAllocation(organizationId, isoDate(firstTask.dueDate), await orgToday(organizationId)) : []
  const costs = new Map()
  const add = (id, v) => id && costs.set(id, (costs.get(id) ?? 0) + v)
  for (const e of expenses) add(e.projectId, num(e._sum.amount))
  for (const b of bills) add(b.projectId, num(b._sum.subtotal))
  for (const s of salaries) add(s.projectId, s.amount)
  return costs
}

/** The whole company's totals for a period, as in the ledger but without the client split. */
export const periodTotals = async (organizationId, from, to) => {
  const data = await loadPeriod(organizationId, from, to)
  const t = bucket()
  for (const i of data.invoices) {
    const v = invoiceValue(i)
    t.invoiced += v.invoiced
    t.revenue += v.revenue
    t.outstanding += v.balance
  }
  for (const p of data.payments) t.received += num(p.amount) + num(p.tds)
  for (const e of data.expenses) t.expenses += num(e.amount)
  for (const b of data.bills) t.bills += num(b.subtotal)
  for (const x of data.salaries) t.salaries += x.amount
  return finish(t)
}

// ---------- Client → project ledger ----------

export const ledger = async (req, q) => {
  const { from, to } = period(q, await orgToday(req.orgId))
  const [data, lifetime] = await Promise.all([loadPeriod(req.orgId, from, to), lifetimeProjectCosts(req.orgId)])
  const projectOf = new Map(data.projects.map((p) => [p.id, p]))

  const clients = new Map() // clientId -> { client, own: bucket, projects: Map }
  const overhead = bucket()
  const total = bucket()
  const slot = (projectId, clientId, client) => {
    const project = projectId ? projectOf.get(projectId) : null
    const cid = project?.clientId ?? clientId
    if (!cid) return project ? ensureProject(null, project) : overhead
    if (!clients.has(cid)) clients.set(cid, { client: project?.client ?? client ?? { id: cid, name: 'Client' }, own: bucket(), projects: new Map() })
    const c = clients.get(cid)
    if (!project) return c.own
    return ensureProject(c, project)
  }
  const internal = new Map() // projects without a client
  function ensureProject(c, project) {
    const map = c ? c.projects : internal
    if (!map.has(project.id)) map.set(project.id, { project, totals: bucket() })
    return map.get(project.id).totals
  }

  for (const i of data.invoices) {
    const v = invoiceValue(i)
    for (const b of [slot(i.projectId, i.clientId, i.client), total]) {
      b.invoiced += v.invoiced
      b.revenue += v.revenue
      b.outstanding += v.balance
    }
  }
  for (const p of data.payments) for (const b of [slot(p.invoice.projectId, p.invoice.clientId, p.invoice.client), total]) b.received += num(p.amount) + num(p.tds)
  for (const e of data.expenses) for (const b of [slot(e.projectId, e.clientId, e.client), total]) b.expenses += num(e.amount)
  for (const x of data.bills) for (const b of [slot(x.projectId, x.clientId, x.client), total]) b.bills += num(x.subtotal)
  for (const s of data.salaries) for (const b of [slot(s.projectId, null, null), total]) b.salaries += s.amount

  // Open projects show even before any money moved, so their budgets can be followed.
  for (const p of data.projects) if (p.status !== 'completed') slot(p.id, p.clientId, p.client)

  const projectOut = ({ project, totals }) => {
    const budget = num(project.budget)
    const spent = round2(lifetime.get(project.id) ?? 0)
    return {
      project: { id: project.id, name: project.name, status: project.status, dueDate: isoDate(project.dueDate) },
      totals: finish(totals),
      budget: { amount: budget, spent, used: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : null },
    }
  }

  const clientRows = [...clients.values()]
    .map((c) => {
      const projects = [...c.projects.values()].map(projectOut)
      const sum = bucket()
      for (const b of [c.own, ...[...c.projects.values()].map((p) => p.totals)]) for (const k of Object.keys(sum)) sum[k] += b[k]
      return { client: c.client, totals: finish(sum), projects: projects.sort((a, b) => b.totals.revenue - a.totals.revenue || a.project.name.localeCompare(b.project.name)), other: finish(c.own) }
    })
    .sort((a, b) => b.totals.revenue - a.totals.revenue || a.client.name.localeCompare(b.client.name))

  return {
    period: { from, to },
    totals: finish(total),
    clients: clientRows,
    internalProjects: [...internal.values()].map(projectOut),
    overhead: finish(overhead),
  }
}

// ---------- One project / one client ----------

const listsFor = async (organizationId, where) => {
  const today = await orgToday(organizationId)
  const [invoices, expenses, bills] = await Promise.all([
    prisma.invoice.findMany({
      where: { organizationId, status: { in: [...ISSUED, 'draft'] }, ...where },
      select: { id: true, number: true, title: true, status: true, issueDate: true, dueDate: true, total: true, taxableTotal: true, cgst: true, sgst: true, igst: true, creditedTotal: true, amountPaid: true, tdsTotal: true, project: { select: { id: true, name: true } } },
      orderBy: { issueDate: 'desc' },
    }),
    prisma.expense.findMany({
      where: { organizationId, status: { not: 'rejected' }, ...where },
      select: { id: true, date: true, description: true, vendor: true, category: true, amount: true, gstAmount: true, total: true, status: true, kind: true, billable: true, invoiceId: true, project: { select: { id: true, name: true } }, submittedBy: { select: { id: true, name: true } } },
      orderBy: { date: 'desc' },
    }),
    prisma.vendorBill.findMany({
      where: { organizationId, status: { not: 'cancelled' }, ...where },
      select: { id: true, billDate: true, dueDate: true, vendorName: true, billNumber: true, description: true, category: true, subtotal: true, gstAmount: true, total: true, amountPaid: true, tdsAmount: true, status: true, billable: true, invoiceId: true, project: { select: { id: true, name: true } } },
      orderBy: { billDate: 'desc' },
    }),
  ])
  return {
    invoices: invoices.map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title,
      status: i.status,
      issueDate: isoDate(i.issueDate),
      dueDate: isoDate(i.dueDate),
      project: i.project,
      ...(i.status === 'draft' ? { invoiced: num(i.total), revenue: num(i.taxableTotal), gst: 0, balance: num(i.total) } : invoiceValue(i)),
      received: round2(num(i.amountPaid) + num(i.tdsTotal)),
      overdue: i.status !== 'draft' && i.status !== 'paid' && isoDate(i.dueDate) < today,
    })),
    expenses: expenses.map((e) => ({ ...e, date: isoDate(e.date), amount: num(e.amount), gstAmount: num(e.gstAmount), total: num(e.total) })),
    bills: bills.map((b) => ({
      ...b,
      billDate: isoDate(b.billDate),
      dueDate: isoDate(b.dueDate),
      subtotal: num(b.subtotal),
      gstAmount: num(b.gstAmount),
      total: num(b.total),
      amountPaid: num(b.amountPaid),
      tdsAmount: num(b.tdsAmount),
      balance: Math.max(0, round2(num(b.total) - num(b.amountPaid) - num(b.tdsAmount))),
    })),
  }
}

/** By month: revenue, costs (expenses + bills + salaries) and money received. */
const trend = (lists, salaries) => {
  const months = new Map()
  const at = (k) => {
    if (!months.has(k)) months.set(k, { month: k, revenue: 0, costs: 0, received: 0 })
    return months.get(k)
  }
  for (const i of lists.invoices) if (i.status !== 'draft') at(i.issueDate.slice(0, 7)).revenue += i.revenue
  for (const e of lists.expenses) if (e.status === 'approved' || e.status === 'reimbursed') at(e.date.slice(0, 7)).costs += e.amount
  for (const b of lists.bills) at(b.billDate.slice(0, 7)).costs += b.subtotal
  for (const s of salaries) at(s.month).costs += s.amount
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({ ...m, revenue: round2(m.revenue), costs: round2(m.costs), received: round2(m.received) }))
}

const summarize = (lists, salaries) => {
  const t = bucket()
  for (const i of lists.invoices) {
    if (i.status === 'draft') continue
    t.invoiced += i.invoiced
    t.revenue += i.revenue
    t.received += i.received
    t.outstanding += i.balance
  }
  for (const e of lists.expenses) if (e.status === 'approved' || e.status === 'reimbursed') t.expenses += e.amount
  for (const b of lists.bills) t.bills += b.subtotal
  for (const s of salaries) t.salaries += s.amount
  return finish(t)
}

const salaryPeople = (rows) => {
  const byPerson = new Map()
  for (const r of rows) {
    const p = byPerson.get(r.userId) ?? { userId: r.userId, name: r.name, amount: 0, tasks: 0, months: new Set() }
    p.amount += r.amount
    p.tasks += r.tasks
    p.months.add(r.month)
    byPerson.set(r.userId, p)
  }
  return [...byPerson.values()].map((p) => ({ ...p, amount: round2(p.amount), months: p.months.size })).sort((a, b) => b.amount - a.amount)
}

const unbilled = (lists) => [
  ...lists.expenses.filter((e) => e.billable && !e.invoiceId && (e.status === 'approved' || e.status === 'reimbursed')).map((e) => ({ kind: 'expense', id: e.id, date: e.date, description: e.description, amount: e.amount })),
  ...lists.bills.filter((b) => b.billable && !b.invoiceId).map((b) => ({ kind: 'bill', id: b.id, date: b.billDate, description: `${b.vendorName}: ${b.description}`, amount: b.subtotal })),
]

const firstActivity = async (organizationId, today) => {
  const t = await prisma.task.findFirst({ where: { organizationId, status: 'done', projectId: { not: null } }, orderBy: { dueDate: 'asc' }, select: { dueDate: true } })
  return t?.dueDate ? isoDate(t.dueDate) : today
}

/** Everything about one project's money, over its whole life. */
export const projectFinance = async (req, id) => {
  const project = await prisma.project.findFirst({
    where: { id, organizationId: req.orgId },
    select: { id: true, name: true, status: true, budget: true, startDate: true, dueDate: true, progress: true, client: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } } },
  })
  if (!project) return null
  const today = await orgToday(req.orgId)
  const [lists, allSalaries] = await Promise.all([listsFor(req.orgId, { projectId: id }), salaryAllocation(req.orgId, await firstActivity(req.orgId, today), today)])
  const salaries = allSalaries.filter((s) => s.projectId === id)
  const totals = summarize(lists, salaries)
  const budget = num(project.budget)
  return {
    project: { ...project, budget, startDate: isoDate(project.startDate), dueDate: isoDate(project.dueDate) },
    totals,
    budget: { amount: budget, spent: totals.costs, used: budget > 0 ? Math.round((totals.costs / budget) * 1000) / 10 : null, left: round2(budget - totals.costs) },
    ...lists,
    salaries: salaryPeople(salaries),
    unbilled: unbilled(lists),
    trend: trend(lists, salaries),
  }
}

/** One client: every project and everything billed or spent for them. */
export const clientFinance = async (req, id) => {
  const client = await prisma.client.findFirst({ where: { id, organizationId: req.orgId }, select: { id: true, name: true } })
  if (!client) return null
  const projects = await prisma.project.findMany({ where: { organizationId: req.orgId, clientId: id }, select: { id: true } })
  const projectIds = projects.map((p) => p.id)
  const where = { OR: [{ clientId: id }, { projectId: { in: projectIds } }] }
  const today = await orgToday(req.orgId)
  const [lists, allSalaries, full] = await Promise.all([
    listsFor(req.orgId, where),
    salaryAllocation(req.orgId, await firstActivity(req.orgId, today), today),
    ledger(req, { from: '2000-01-01', to: today }),
  ])
  const salaries = allSalaries.filter((s) => s.projectId && projectIds.includes(s.projectId))
  return {
    client,
    totals: summarize(lists, salaries),
    projects: full.clients.find((c) => c.client.id === id)?.projects ?? [],
    ...lists,
    salaries: salaryPeople(salaries),
    unbilled: unbilled(lists),
    trend: trend(lists, salaries),
  }
}

// ---------- Overview: the company ----------

const lastMonths = (n, today) => {
  const out = []
  const d = toDbDate(today)
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1))
    out.push(x.toISOString().slice(0, 7))
  }
  return out
}

/** Month-by-month profit and loss, cash flow and GST for the last `n` months. */
export const monthly = async (organizationId, n = 12) => monthlyRows(organizationId, lastMonths(n, await orgToday(organizationId)))

/** The same, for these months (YYYY-MM, consecutive, oldest first). */
export const monthlyRows = async (organizationId, months) => {
  if (!months.length) return []
  const from = `${months[0]}-01`
  const to = isoDate(monthEnd(months[months.length - 1]))
  const range = { gte: toDbDate(from), lte: toDbDate(to) }
  const timeZone = await orgTimeZone(organizationId)
  // Reimbursements are saved as a moment, not a date: fetch a day either side, then go by the local month.
  const moments = { gte: new Date(range.gte.getTime() - 86400000), lte: new Date(range.lte.getTime() + 2 * 86400000) }
  const [data, billPayments, claimsPaid, slips] = await Promise.all([
    loadPeriod(organizationId, from, to),
    prisma.vendorBillPayment.findMany({ where: { bill: { organizationId }, date: range }, select: { amount: true, date: true } }),
    prisma.expense.findMany({ where: { organizationId, kind: 'claim', status: 'reimbursed', reimbursedAt: moments }, select: { total: true, reimbursedAt: true } }),
    prisma.payslip.findMany({
      where: { organizationId, OR: months.map((k) => ({ year: Number(k.slice(0, 4)), month: Number(k.slice(5)) })) },
      select: { year: true, month: true, netPay: true },
    }),
  ])
  const rows = new Map(months.map((m) => [m, { month: m, revenue: 0, expenses: 0, bills: 0, salaries: 0, cashIn: 0, cashOut: 0, gstOut: 0, gstIn: 0 }]))
  const at = (d) => rows.get(typeof d === 'string' ? d.slice(0, 7) : monthKey(d))
  for (const i of data.invoices) {
    const r = at(i.issueDate)
    if (!r) continue
    const v = invoiceValue(i)
    r.revenue += v.revenue
    r.gstOut += v.gst
  }
  for (const p of data.payments) {
    const r = at(p.date)
    if (r) r.cashIn += num(p.amount)
  }
  for (const e of data.expenses) {
    const r = at(e.date)
    if (!r) continue
    r.expenses += num(e.amount)
    r.gstIn += num(e.gstAmount)
    // Company expenses are paid when made; claims when reimbursed (below).
    if (e.kind === 'company') r.cashOut += num(e.total)
  }
  for (const c of claimsPaid) {
    const r = at(dayIn(timeZone, c.reimbursedAt))
    if (r) r.cashOut += num(c.total)
  }
  for (const b of data.bills) {
    const r = at(b.billDate)
    if (!r) continue
    r.bills += num(b.subtotal)
    r.gstIn += num(b.gstAmount)
  }
  for (const p of billPayments) {
    const r = at(p.date)
    if (r) r.cashOut += num(p.amount)
  }
  for (const s of data.salaries) {
    const r = rows.get(s.month)
    if (r) r.salaries += s.amount
  }
  for (const s of slips) {
    const r = rows.get(`${s.year}-${String(s.month).padStart(2, '0')}`)
    if (r) r.cashOut += num(s.netPay) // net pay leaves the bank; deductions are paid to the government separately
  }
  return [...rows.values()].map((r) => {
    const out = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? round2(v) : v]))
    out.costs = round2(out.expenses + out.bills + out.salaries)
    out.profit = round2(out.revenue - out.costs)
    out.netCash = round2(out.cashIn - out.cashOut)
    out.gstNet = round2(out.gstOut - out.gstIn)
    return out
  })
}

export const overview = async (req, q) => {
  const today = await orgToday(req.orgId)
  const p = period(q, today)
  const monthStartIso = `${today.slice(0, 7)}-01`
  const [led, months, receivables, payables, claims, budgets, spendThisMonth, unbilledExp, unbilledBills] = await Promise.all([
    ledger(req, p),
    monthly(req.orgId, 12),
    prisma.invoice.findMany({ where: { organizationId: req.orgId, status: { in: ['sent', 'partially_paid'] } }, select: { total: true, amountPaid: true, tdsTotal: true, creditedTotal: true, dueDate: true } }),
    prisma.vendorBill.findMany({ where: { organizationId: req.orgId, status: { in: ['open', 'partially_paid'] } }, select: { total: true, amountPaid: true, tdsAmount: true, dueDate: true } }),
    prisma.expense.groupBy({ by: ['status'], where: { organizationId: req.orgId, kind: 'claim', status: { in: ['pending', 'approved'] } }, _sum: { total: true }, _count: true }),
    prisma.budget.findMany({ where: { organizationId: req.orgId } }),
    Promise.all([
      prisma.expense.groupBy({ by: ['category'], where: { organizationId: req.orgId, status: { in: ['approved', 'reimbursed'] }, date: { gte: toDbDate(monthStartIso) } }, _sum: { amount: true } }),
      prisma.vendorBill.groupBy({ by: ['category'], where: { organizationId: req.orgId, status: { not: 'cancelled' }, billDate: { gte: toDbDate(monthStartIso) } }, _sum: { subtotal: true } }),
    ]),
    prisma.expense.aggregate({ where: { organizationId: req.orgId, billable: true, invoiceId: null, status: { in: ['approved', 'reimbursed'] } }, _sum: { amount: true }, _count: true }),
    prisma.vendorBill.aggregate({ where: { organizationId: req.orgId, billable: true, invoiceId: null, status: { not: 'cancelled' } }, _sum: { subtotal: true }, _count: true }),
  ])
  const due = (rows, paidKeys) =>
    rows.reduce(
      (acc, r) => {
        const balance = Math.max(0, num(r.total) - paidKeys.reduce((s, k) => s + num(r[k]), 0))
        acc.total += balance
        if (r.dueDate && isoDate(r.dueDate) < today) acc.overdue += balance
        return acc
      },
      { total: 0, overdue: 0 },
    )
  const recv = due(receivables, ['amountPaid', 'tdsTotal', 'creditedTotal'])
  const pay = due(payables, ['amountPaid', 'tdsAmount'])
  const claim = (s) => claims.find((c) => c.status === s)
  const spent = new Map()
  for (const e of spendThisMonth[0]) spent.set(e.category, (spent.get(e.category) ?? 0) + num(e._sum.amount))
  for (const b of spendThisMonth[1]) spent.set(b.category, (spent.get(b.category) ?? 0) + num(b._sum.subtotal))
  const cash = months.reduce((s, m) => s + (m.month >= p.from.slice(0, 7) && m.month <= p.to.slice(0, 7) ? m.netCash : 0), 0)

  const allProjects = [...led.clients.flatMap((c) => c.projects.map((x) => ({ ...x, client: c.client }))), ...led.internalProjects.map((x) => ({ ...x, client: null }))]
  return {
    period: led.period,
    totals: led.totals,
    netCash: round2(cash),
    receivables: { total: round2(recv.total), overdue: round2(recv.overdue) },
    payables: { total: round2(pay.total), overdue: round2(pay.overdue), open: payables.length },
    claims: {
      pending: { count: claim('pending')?._count ?? 0, amount: round2(num(claim('pending')?._sum.total)) },
      toReimburse: { count: claim('approved')?._count ?? 0, amount: round2(num(claim('approved')?._sum.total)) },
    },
    unbilled: { count: unbilledExp._count + unbilledBills._count, amount: round2(num(unbilledExp._sum.amount) + num(unbilledBills._sum.subtotal)) },
    months,
    categoriesThisMonth: [...new Set([...spent.keys(), ...budgets.map((b) => b.category)])]
      .map((category) => {
        const limit = num(budgets.find((b) => b.category === category)?.monthlyLimit)
        const s = round2(spent.get(category) ?? 0)
        return { category, spent: s, limit: limit || null, used: limit ? Math.round((s / limit) * 1000) / 10 : null }
      })
      .sort((a, b) => b.spent - a.spent),
    topClients: led.clients.slice(0, 6).map((c) => ({ client: c.client, totals: c.totals })),
    overBudget: allProjects
      .filter((x) => x.budget.used !== null && x.budget.used >= 90)
      .sort((a, b) => b.budget.used - a.budget.used)
      .slice(0, 6),
    overhead: led.overhead,
  }
}
