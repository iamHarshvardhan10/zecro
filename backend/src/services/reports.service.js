import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { balanceOf as invoiceBalance, round2 } from './invoiceCalc.js'
import * as finance from './finance.service.js'
import { financialYear, invoiceValue, ledger, monthlyRows, monthsBetween, periodTotals } from './financeReports.service.js'
import * as inventory from './inventory.service.js'
import { holidaysBetween } from './holiday.service.js'
import { DEFAULT_SETTINGS, isWorkingDay } from './payrollCalc.js'

// The Reports page: what happened over a period, worked out from the real records of every module.
//
// Everything here needs reports.view, and each section also needs the permission of the module it
// reads, so a report never shows more than the module itself would (SECTIONS below). Without crm.all
// the sales report covers only the member's own clients and deals. Parts of a section that need a
// further permission come back as null and the page leaves them out.
//
// A period is whole months ("2026-04" to "2027-03"), the financial year by default. Figures that are
// about today, not the period (open pipeline, what clients owe, stock on hand), are named `now`.
// Changes compare with the same number of months just before; while a period is still running, only
// the same part of the earlier one counts, so a half-finished year isn't set against a full one.
//
// Finance figures come from financeReports.service.js: Reports and Finance always agree.

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_MONTHS = 36
const ISSUED = ['sent', 'partially_paid', 'paid']
const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation']
const NOT_SET = 'Not set'

const num = (d) => (d == null ? 0 : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const addDays = (iso, n) => isoDate(new Date(toDbDate(iso).getTime() + n * DAY_MS))
const daysBetween = (a, b) => Math.round((toDbDate(b) - toDbDate(a)) / DAY_MS)
const round1 = (n) => Math.round(n * 10) / 10
const sumOf = (rows, fn) => round2(rows.reduce((s, r) => s + fn(r), 0))
const share = (part, whole) => (whole > 0 ? round1((part / whole) * 100) : null)
const average = (list) => (list.length ? round1(list.reduce((s, n) => s + n, 0) / list.length) : null)
// Percent change. None when there was next to nothing before: "up 6,000%" tells nobody anything.
const change = (now, before) => {
  const pct = before ? round1(((now - before) / Math.abs(before)) * 100) : null
  return pct !== null && Math.abs(pct) < 1000 ? pct : null
}
const can = (req, p) => req.permissions.has(p)

// ---------- Period ----------

const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}
const lastDay = (ym) => addDays(`${shiftMonth(ym, 1)}-01`, -1)
const monthCount = (from, to) => {
  const [a, b] = [from, to].map((ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5)))
  return b - a + 1
}

const loadPeriod = async (req, q) => {
  const org = await prisma.organization.findUnique({ where: { id: req.orgId }, select: { timeZone: true } })
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: org?.timeZone ?? 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
  const localDay = (at) => fmt.format(at)
  const today = localDay(new Date())
  const fy = financialYear(today)
  const fromMonth = q.from ?? fy.from.slice(0, 7)
  const toMonth = q.to ?? fy.to.slice(0, 7)
  const count = monthCount(fromMonth, toMonth)
  if (count < 1) throw new ApiError(400, 'The first month must be before the last')
  if (count > MAX_MONTHS) throw new ApiError(400, `Choose at most ${MAX_MONTHS} months`)

  const from = `${fromMonth}-01`
  const to = lastDay(toMonth)
  let previous = null
  if (from <= today) {
    const endMonth = shiftMonth(to <= today ? toMonth : today.slice(0, 7), -count)
    const sameDay = `${endMonth}-${today.slice(8)}`
    previous = { from: `${shiftMonth(fromMonth, -count)}-01`, to: to <= today || sameDay > lastDay(endMonth) ? lastDay(endMonth) : sameDay }
  }
  return { from, to, today, previous, months: monthsBetween(from, to, today), localDay }
}

const dates = ({ from, to }) => ({ gte: toDbDate(from), lte: toDbDate(to) })
// Timestamps belong to a day in the office's time zone: fetch a day more on each side, then filter.
const instants = ({ from, to }) => ({ gte: toDbDate(addDays(from, -1)), lt: toDbDate(addDays(to, 2)) })
const within = (p, range = p) => (at) => {
  if (!at) return false
  const day = p.localDay(at)
  return day >= range.from && day <= range.to
}

/** One row per month of the period so far, with these keys at 0, and a function to find a day's row. */
const byMonth = (p, keys) => {
  const rows = new Map(p.months.map((month) => [month, { month, ...Object.fromEntries(keys.map((k) => [k, 0])) }]))
  return {
    at: (iso) => rows.get(iso.slice(0, 7)),
    rows: () => [...rows.values()].map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? round2(v) : v]))),
  }
}

/** Groups into { key, label, ...zeros }, created on first use. */
const groups = (zeros) => {
  const map = new Map()
  return {
    at: (key, label = key) => {
      if (!map.has(key)) map.set(key, { key, label, ...zeros })
      return map.get(key)
    },
    list: () => [...map.values()],
  }
}

// ---------- Sales ----------

const dealScope = (req) => (can(req, 'crm.all') ? {} : { OR: [{ ownerId: req.user.id }, { client: { ownerId: req.user.id } }] })
const clientName = (d) => d.client?.name ?? d.company ?? null
const dealSelect = {
  id: true, title: true, company: true, value: true, stage: true, probability: true, source: true, lostReason: true, createdAt: true, closedAt: true, expectedClose: true,
  client: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
}

const loadDeals = async (req, p) => {
  const base = { organizationId: req.orgId, ...dealScope(req) }
  const [closed, created] = await Promise.all([
    prisma.lead.findMany({ where: { ...base, stage: { in: ['won', 'lost'] }, closedAt: instants(p) }, select: dealSelect, orderBy: { closedAt: 'desc' } }),
    prisma.lead.findMany({ where: { ...base, createdAt: instants(p) }, select: dealSelect, orderBy: { createdAt: 'desc' } }),
  ])
  const inPeriod = within(p)
  return { closed: closed.filter((d) => inPeriod(d.closedAt)), created: created.filter((d) => inPeriod(d.createdAt)) }
}

const loadProposals = async (req, p) => {
  const rows = await prisma.proposal.findMany({
    where: { organizationId: req.orgId, sentAt: instants(p), ...dealScope(req) },
    select: {
      number: true, title: true, status: true, value: true, sentAt: true, firstViewedAt: true, respondedAt: true, validUntil: true, declineReason: true, recipientName: true,
      client: { select: { name: true } },
      owner: { select: { name: true } },
    },
    orderBy: { sentAt: 'desc' },
  })
  return rows.filter((r) => within(p)(r.sentAt))
}

const wonValue = async (req, p, range) => {
  const rows = await prisma.lead.findMany({
    where: { organizationId: req.orgId, stage: 'won', closedAt: instants(range), ...dealScope(req) },
    select: { value: true, closedAt: true },
  })
  return sumOf(rows.filter((d) => within(p, range)(d.closedAt)), (d) => num(d.value))
}

const sales = async (req, p) => {
  const [{ closed, created }, open, proposals, before] = await Promise.all([
    loadDeals(req, p),
    prisma.lead.findMany({ where: { organizationId: req.orgId, stage: { in: OPEN_STAGES }, ...dealScope(req) }, select: { stage: true, value: true, probability: true } }),
    can(req, 'proposals.view') ? loadProposals(req, p) : null,
    p.previous ? wonValue(req, p, p.previous) : 0,
  ])
  const won = closed.filter((d) => d.stage === 'won')
  const lost = closed.filter((d) => d.stage === 'lost')
  const total = sumOf(won, (d) => num(d.value))

  const months = byMonth(p, ['wonValue', 'won', 'lost', 'created'])
  const owners = groups({ won: 0, wonValue: 0, lost: 0 })
  const sources = groups({ created: 0, won: 0, wonValue: 0 })
  const reasons = groups({ count: 0, value: 0 })
  for (const d of created) {
    const m = months.at(p.localDay(d.createdAt))
    if (m) m.created += 1
    sources.at(d.source?.trim() || NOT_SET).created += 1
  }
  for (const d of closed) {
    const m = months.at(p.localDay(d.closedAt))
    const o = owners.at(d.owner?.id ?? '', d.owner?.name ?? 'No owner')
    if (d.stage === 'won') {
      const source = sources.at(d.source?.trim() || NOT_SET)
      for (const row of [m, o, source]) {
        if (!row) continue
        row.won += 1
        row.wonValue += num(d.value)
      }
    } else {
      for (const row of [m, o]) if (row) row.lost += 1
      const r = reasons.at(d.lostReason?.trim() || 'No reason given')
      r.count += 1
      r.value += num(d.value)
    }
  }

  const accepted = proposals?.filter((x) => x.status === 'accepted') ?? []
  const declined = proposals?.filter((x) => x.status === 'declined') ?? []
  return {
    ownOnly: !can(req, 'crm.all'),
    totals: {
      wonValue: total,
      won: won.length,
      lost: lost.length,
      created: created.length,
      winRate: share(won.length, closed.length),
      averageDeal: won.length ? round2(total / won.length) : null,
      daysToWin: average(won.map((d) => Math.max(0, daysBetween(p.localDay(d.createdAt), p.localDay(d.closedAt))))),
    },
    change: { wonValue: change(total, before) },
    months: months.rows(),
    now: {
      openValue: sumOf(open, (d) => num(d.value)),
      weighted: sumOf(open, (d) => (num(d.value) * d.probability) / 100),
      stages: OPEN_STAGES.map((stage) => {
        const rows = open.filter((d) => d.stage === stage)
        return { stage, count: rows.length, value: sumOf(rows, (d) => num(d.value)) }
      }),
    },
    owners: owners.list().map((o) => ({ ...o, wonValue: round2(o.wonValue), winRate: share(o.won, o.won + o.lost) })).sort((a, b) => b.wonValue - a.wonValue || b.won - a.won),
    sources: sources.list().map((s) => ({ ...s, wonValue: round2(s.wonValue) })).sort((a, b) => b.wonValue - a.wonValue || b.created - a.created),
    lostReasons: reasons.list().map((r) => ({ ...r, value: round2(r.value) })).sort((a, b) => b.count - a.count),
    proposals: proposals && {
      sent: proposals.length,
      accepted: accepted.length,
      declined: declined.length,
      waiting: proposals.length - accepted.length - declined.length,
      acceptedValue: sumOf(accepted, (x) => num(x.value)),
      acceptanceRate: share(accepted.length, accepted.length + declined.length),
      daysToAnswer: average([...accepted, ...declined].filter((x) => x.respondedAt).map((x) => Math.max(0, daysBetween(p.localDay(x.sentAt), p.localDay(x.respondedAt))))),
    },
  }
}

const dealsCsv = async (req, p) => {
  const { closed, created } = await loadDeals(req, p)
  const rows = [...new Map([...closed, ...created].map((d) => [d.id, d])).values()]
  return [
    ['Deal', 'Client', 'Owner', 'Stage', 'Value', 'Source', 'Created', 'Expected close', 'Closed', 'Lost reason'],
    ...rows.map((d) => [d.title, clientName(d), d.owner?.name, d.stage, num(d.value), d.source, p.localDay(d.createdAt), isoDate(d.expectedClose), d.closedAt ? p.localDay(d.closedAt) : '', d.lostReason]),
  ]
}

const proposalsCsv = async (req, p) => [
  ['Number', 'Title', 'Client', 'Owner', 'Status', 'Value (incl. GST)', 'Sent', 'First opened', 'Answered', 'Valid until', 'Decline reason'],
  ...(await loadProposals(req, p)).map((x) => [
    x.number, x.title, x.client?.name ?? x.recipientName, x.owner?.name, x.status, num(x.value), p.localDay(x.sentAt),
    x.firstViewedAt ? p.localDay(x.firstViewedAt) : '', x.respondedAt ? p.localDay(x.respondedAt) : '', isoDate(x.validUntil), x.declineReason,
  ]),
]

// ---------- Invoices & payments ----------

const AGES = [
  ['current', 'Not due yet', -Infinity, 0],
  ['d30', '1–30 days late', 1, 30],
  ['d60', '31–60 days late', 31, 60],
  ['d90', '61–90 days late', 61, 90],
  ['older', 'Over 90 days late', 91, Infinity],
]
const ageOf = (daysLate) => AGES.find(([, , min, max]) => daysLate >= min && daysLate <= max)

const invoiceSelect = {
  id: true, number: true, title: true, status: true, issueDate: true, dueDate: true, placeOfSupply: true, clientId: true,
  subtotal: true, discountTotal: true, taxableTotal: true, cgst: true, sgst: true, igst: true, total: true, amountPaid: true, tdsTotal: true, creditedTotal: true,
  client: { select: { id: true, name: true, gstin: true } },
  project: { select: { name: true } },
}
const issuedIn = (organizationId, range) =>
  prisma.invoice.findMany({ where: { organizationId, status: { in: ISSUED }, issueDate: dates(range) }, select: invoiceSelect, orderBy: [{ issueDate: 'asc' }, { number: 'asc' }] })
const paymentsIn = (organizationId, range) =>
  prisma.invoicePayment.findMany({
    where: { organizationId, date: dates(range) },
    select: { date: true, amount: true, tds: true, mode: true, reference: true, invoice: { select: { number: true, client: { select: { id: true, name: true } } } } },
    orderBy: { date: 'asc' },
  })
const received = (x) => num(x.amount) + num(x.tds)

const unpaidNow = async (organizationId, today) => {
  const rows = await prisma.invoice.findMany({ where: { organizationId, status: { in: ['sent', 'partially_paid'] } }, select: invoiceSelect, orderBy: { dueDate: 'asc' } })
  return rows
    .map((i) => ({ ...i, balance: Math.max(0, invoiceBalance(i)), daysLate: Math.max(0, daysBetween(isoDate(i.dueDate), today)) }))
    .filter((i) => i.balance > 0.005)
}

const invoices = async (req, p) => {
  const [issued, payments, unpaid, paid, issuedBefore, paymentsBefore] = await Promise.all([
    issuedIn(req.orgId, p),
    paymentsIn(req.orgId, p),
    unpaidNow(req.orgId, p.today),
    // How long clients take: invoices settled in full whose last payment fell in the period.
    prisma.invoice.findMany({
      where: { organizationId: req.orgId, status: 'paid', payments: { some: { date: dates(p) } } },
      select: { issueDate: true, payments: { select: { date: true }, orderBy: { date: 'desc' }, take: 1 } },
    }),
    p.previous ? issuedIn(req.orgId, p.previous) : [],
    p.previous ? paymentsIn(req.orgId, p.previous) : [],
  ])

  const months = byMonth(p, ['invoiced', 'received'])
  const clients = groups({ invoiced: 0, received: 0, owed: 0 })
  for (const i of issued) {
    const v = invoiceValue(i)
    const m = months.at(isoDate(i.issueDate))
    if (m) m.invoiced += v.invoiced
    clients.at(i.client.id, i.client.name).invoiced += v.invoiced
  }
  for (const x of payments) {
    const m = months.at(isoDate(x.date))
    if (m) m.received += received(x)
    clients.at(x.invoice.client.id, x.invoice.client.name).received += received(x)
  }
  const ages = AGES.map(([key, label]) => ({ key, label, count: 0, amount: 0 }))
  for (const i of unpaid) {
    clients.at(i.client.id, i.client.name).owed += i.balance
    const age = ages.find((a) => a.key === ageOf(i.daysLate)[0])
    age.count += 1
    age.amount += i.balance
  }

  const invoiced = sumOf(issued, (i) => invoiceValue(i).invoiced)
  const got = sumOf(payments, received)
  const late = unpaid.filter((i) => i.daysLate > 0)
  return {
    totals: {
      invoiced,
      count: issued.length,
      received: got,
      gst: sumOf(issued, (i) => invoiceValue(i).gst),
      tds: sumOf(payments, (x) => num(x.tds)),
      daysToPay: average(
        paid.filter((i) => isoDate(i.payments[0].date) >= p.from && isoDate(i.payments[0].date) <= p.to).map((i) => Math.max(0, daysBetween(isoDate(i.issueDate), isoDate(i.payments[0].date)))),
      ),
    },
    change: {
      invoiced: change(invoiced, sumOf(issuedBefore, (i) => invoiceValue(i).invoiced)),
      received: change(got, sumOf(paymentsBefore, received)),
    },
    months: months.rows(),
    now: {
      owed: sumOf(unpaid, (i) => i.balance),
      overdue: sumOf(late, (i) => i.balance),
      overdueCount: late.length,
      ages: ages.map((a) => ({ ...a, amount: round2(a.amount) })),
    },
    clients: clients
      .list()
      .map((c) => ({ ...c, invoiced: round2(c.invoiced), received: round2(c.received), owed: round2(c.owed) }))
      .sort((a, b) => b.invoiced - a.invoiced || b.owed - a.owed),
  }
}

const invoicesCsv = async (req, p) => [
  ['Number', 'Date', 'Due date', 'Client', 'GSTIN', 'Place of supply', 'Project', 'Title', 'Taxable value', 'CGST', 'SGST', 'IGST', 'Total', 'Credit notes', 'Received', 'TDS', 'Balance', 'Status'],
  ...(await issuedIn(req.orgId, p)).map((i) => [
    i.number, isoDate(i.issueDate), isoDate(i.dueDate), i.client.name, i.client.gstin, i.placeOfSupply, i.project?.name, i.title,
    num(i.taxableTotal), num(i.cgst), num(i.sgst), num(i.igst), num(i.total), num(i.creditedTotal), num(i.amountPaid), num(i.tdsTotal), Math.max(0, invoiceBalance(i)), i.status,
  ]),
]

const paymentsCsv = async (req, p) => [
  ['Date', 'Invoice', 'Client', 'Amount', 'TDS', 'Mode', 'Reference'],
  ...(await paymentsIn(req.orgId, p)).map((x) => [isoDate(x.date), x.invoice.number, x.invoice.client.name, num(x.amount), num(x.tds), x.mode, x.reference]),
]

const receivablesCsv = async (req, p) => [
  ['Client', 'Invoice', 'Date', 'Due date', 'Total', 'Balance', 'Days late', 'Age'],
  ...(await unpaidNow(req.orgId, p.today)).map((i) => [i.client.name, i.number, isoDate(i.issueDate), isoDate(i.dueDate), num(i.total), i.balance, i.daysLate, ageOf(i.daysLate)[1]]),
]

// ---------- Profit & costs ----------

const profit = async (req, p) => {
  const costRange = dates(p)
  const [led, months, before, expenses, bills] = await Promise.all([
    ledger(req, { from: p.from, to: p.to }),
    monthlyRows(req.orgId, p.months),
    p.previous ? periodTotals(req.orgId, p.previous.from, p.previous.to) : null,
    prisma.expense.groupBy({ by: ['category'], where: { organizationId: req.orgId, status: { in: ['approved', 'reimbursed'] }, date: costRange }, _sum: { amount: true } }),
    prisma.vendorBill.groupBy({ by: ['category'], where: { organizationId: req.orgId, status: { not: 'cancelled' }, billDate: costRange }, _sum: { subtotal: true } }),
  ])
  const categories = groups({ amount: 0 })
  const label = (key) => finance.FINANCE_CATEGORIES.find((c) => c.key === key)?.label ?? key
  if (led.totals.salaries) categories.at('salaries', 'Salaries').amount += led.totals.salaries
  for (const e of expenses) categories.at(e.category, label(e.category)).amount += num(e._sum.amount)
  for (const b of bills) categories.at(b.category, label(b.category)).amount += num(b._sum.subtotal)

  const projects = [
    ...led.clients.flatMap((c) => c.projects.map((x) => ({ ...x, client: c.client.name }))),
    ...led.internalProjects.map((x) => ({ ...x, client: null })),
  ]
  const { revenue, costs, profit: net, margin, salaries, expenses: spent, bills: billed } = led.totals
  return {
    totals: { revenue, costs, profit: net, margin, salaries, expenses: spent, bills: billed, netCash: sumOf(months, (m) => m.netCash) },
    change: before ? { revenue: change(revenue, before.revenue), costs: change(costs, before.costs), profit: change(net, before.profit) } : {},
    months: months.map((m) => ({ month: m.month, revenue: m.revenue, costs: m.costs, profit: m.profit, cashIn: m.cashIn, cashOut: m.cashOut, netCash: m.netCash, gstNet: m.gstNet })),
    categories: categories.list().map((c) => ({ ...c, amount: round2(c.amount), share: share(c.amount, costs) })).sort((a, b) => b.amount - a.amount),
    projects: projects
      .filter((x) => x.totals.revenue || x.totals.costs)
      .map((x) => ({ id: x.project.id, name: x.project.name, client: x.client, revenue: x.totals.revenue, costs: x.totals.costs, profit: x.totals.profit, margin: x.totals.margin }))
      .sort((a, b) => b.profit - a.profit),
    overhead: led.overhead.costs,
  }
}

const profitCsv = async (req, p) => [
  ['Month', 'Revenue (excl. GST)', 'Expenses', 'Vendor bills', 'Salaries', 'Total cost', 'Profit', 'Money in', 'Money out', 'Net cash', 'GST collected', 'GST paid (input)', 'Net GST'],
  ...(await monthlyRows(req.orgId, p.months)).map((m) => [m.month, m.revenue, m.expenses, m.bills, m.salaries, m.costs, m.profit, m.cashIn, m.cashOut, m.netCash, m.gstOut, m.gstIn, m.gstNet]),
]

// ---------- Projects & tasks ----------

// A finished task's dueDate is the day it was finished on (unfinished ones move forward to today),
// and plannedDate the day it was first planned for.
const finishedIn = (range) => ({ status: 'done', dueDate: dates(range) })
const carriedDays = (t) => (t.plannedDate && t.dueDate ? Math.max(0, daysBetween(isoDate(t.plannedDate), isoDate(t.dueDate))) : 0)

const loadProjects = async (req, p) => {
  const [projects, done, open] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId: req.orgId },
      select: { id: true, name: true, status: true, progress: true, startDate: true, dueDate: true, client: { select: { name: true } }, lead: { select: { name: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.task.groupBy({ by: ['projectId'], where: { organizationId: req.orgId, projectId: { not: null }, ...finishedIn(p) }, _count: true }),
    prisma.task.groupBy({ by: ['projectId'], where: { organizationId: req.orgId, projectId: { not: null }, status: { not: 'done' } }, _count: true }),
  ])
  const countIn = (rows, id) => rows.find((r) => r.projectId === id)?._count ?? 0
  return projects.map((x) => ({
    id: x.id,
    name: x.name,
    client: x.client?.name ?? null,
    lead: x.lead?.name ?? null,
    status: x.status,
    progress: x.progress,
    startDate: isoDate(x.startDate),
    dueDate: isoDate(x.dueDate),
    late: x.status !== 'completed' && !!x.dueDate && isoDate(x.dueDate) < p.today,
    done: countIn(done, x.id),
    open: countIn(open, x.id),
  }))
}

const loadTasks = async (req, p) => {
  const base = { organizationId: req.orgId }
  const [done, open, before] = await Promise.all([
    prisma.task.findMany({ where: { ...base, ...finishedIn(p) }, select: { dueDate: true, plannedDate: true, assignee: { select: { id: true, name: true } } } }),
    prisma.task.findMany({ where: { ...base, status: { not: 'done' } }, select: { plannedDate: true, dueDate: true, assignee: { select: { id: true, name: true } } } }),
    p.previous ? prisma.task.count({ where: { ...base, ...finishedIn(p.previous) } }) : 0,
  ])
  const months = byMonth(p, ['done'])
  const people = groups({ done: 0, onTime: 0, open: 0, late: 0 })
  for (const t of done) {
    const m = months.at(isoDate(t.dueDate))
    if (m) m.done += 1
    const row = people.at(t.assignee?.id ?? '', t.assignee?.name ?? 'Unassigned')
    row.done += 1
    if (!carriedDays(t)) row.onTime += 1
  }
  for (const t of open) {
    const row = people.at(t.assignee?.id ?? '', t.assignee?.name ?? 'Unassigned')
    row.open += 1
    const planned = t.plannedDate ?? t.dueDate
    if (planned && isoDate(planned) < p.today) row.late += 1
  }
  const rows = people.list()
  const onTime = rows.reduce((s, r) => s + r.onTime, 0)
  return {
    done: done.length,
    change: change(done.length, before),
    onTimeRate: share(onTime, done.length),
    openNow: open.length,
    lateNow: rows.reduce((s, r) => s + r.late, 0),
    months: months.rows(),
    people: rows.map(({ onTime: n, ...r }) => ({ ...r, onTimeRate: share(n, r.done) })).sort((a, b) => b.done - a.done || b.open - a.open),
  }
}

const work = async (req, p) => {
  const [projects, tasks] = await Promise.all([
    can(req, 'projects.view') ? loadProjects(req, p) : null,
    can(req, 'tasks.view') ? loadTasks(req, p) : null,
  ])
  return {
    projects: projects && {
      active: projects.filter((x) => x.status === 'active').length,
      late: projects.filter((x) => x.late).length,
      // Finished projects stay in the list only when work was done on them in the period.
      list: projects.filter((x) => x.status !== 'completed' || x.done).sort((a, b) => Number(b.late) - Number(a.late) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')),
    },
    tasks,
  }
}

const tasksCsv = async (req, p) => {
  const rows = await prisma.task.findMany({
    where: { organizationId: req.orgId, ...finishedIn(p) },
    select: { title: true, priority: true, plannedDate: true, dueDate: true, assignee: { select: { name: true } }, project: { select: { name: true, client: { select: { name: true } } } } },
    orderBy: { dueDate: 'asc' },
  })
  const withProjects = can(req, 'projects.view')
  return [
    ['Finished', 'Planned for', 'Days carried over', 'Task', 'Assignee', 'Priority', ...(withProjects ? ['Project', 'Client'] : [])],
    ...rows.map((t) => [isoDate(t.dueDate), isoDate(t.plannedDate), carriedDays(t), t.title, t.assignee?.name, t.priority, ...(withProjects ? [t.project?.name, t.project?.client?.name] : [])]),
  ]
}

const projectsCsv = async (req, p) => [
  ['Project', 'Client', 'Lead', 'Status', 'Progress %', 'Start', 'Due', 'Late', 'Tasks finished in the period', 'Open tasks'],
  ...(await loadProjects(req, p)).map((x) => [x.name, x.client, x.lead, x.status, x.progress, x.startDate, x.dueDate, x.late ? 'yes' : 'no', x.done, x.open]),
]

// ---------- People ----------

const loadUsers = async (organizationId) => {
  const users = await prisma.user.findMany({
    where: { organizationId },
    select: {
      id: true, name: true, isActive: true, createdAt: true,
      profile: { select: { designation: true, department: true, dateOfJoining: true } },
      employment: { select: { status: true, employmentType: true, lastWorkingDay: true, exitType: true } },
    },
    orderBy: { name: 'asc' },
  })
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    isActive: u.isActive,
    designation: u.profile?.designation ?? null,
    department: u.profile?.department?.trim() || null,
    joined: isoDate(u.profile?.dateOfJoining) ?? isoDate(u.createdAt),
    joinDateKnown: !!u.profile?.dateOfJoining,
    left: u.employment?.status === 'exited' || u.employment?.status === 'notice_period' ? isoDate(u.employment.lastWorkingDay) : null,
    type: u.employment?.employmentType ?? null,
    status: u.employment?.status ?? null,
    exitType: u.employment?.exitType ?? null,
  }))
}
// Someone deactivated with no last working day on record isn't counted: when they left is unknown.
const employedOn = (day) => (u) => u.joined <= day && (u.left ? u.left >= day : u.isActive)

const headcount = (users, p) => {
  const end = p.to < p.today ? p.to : p.today
  const start = p.from < p.today ? p.from : p.today
  // As on the People page, only a joining date on record makes someone a joiner.
  const joined = users.filter((u) => u.joinDateKnown && u.joined >= p.from && u.joined <= end)
  const left = users.filter((u) => u.left && u.left >= p.from && u.left <= end)
  const months = byMonth(p, ['joined', 'left'])
  for (const u of joined) months.at(u.joined).joined += 1
  for (const u of left) months.at(u.left).left += 1
  const staff = users.filter(employedOn(end))
  const departments = groups({ count: 0 })
  for (const u of staff) departments.at(u.department ?? NOT_SET).count += 1
  // The day before the period, so that people who joined on its first day count as joiners.
  const averageStaff = (users.filter(employedOn(addDays(start, -1))).length + staff.length) / 2
  return {
    count: staff.length,
    joined: joined.length,
    left: left.length,
    turnover: share(left.length, averageStaff),
    months: months.rows(),
    departments: departments.list().sort((a, b) => b.count - a.count),
  }
}

/** Per person: working days, approved leave and days checked in. Weekly offs as set in Payroll; holidays don't count. */
const loadDays = async (req, p, users) => {
  const base = { organizationId: req.orgId }
  const [leaves, records, first, own, rules, holidays] = await Promise.all([
    prisma.leaveRequest.findMany({
      where: { ...base, status: 'approved', from: { lte: toDbDate(p.to) }, to: { gte: toDbDate(p.from) } },
      select: { userId: true, type: true, duration: true, from: true, to: true },
    }),
    prisma.attendanceRecord.findMany({ where: { ...base, date: dates(p) }, select: { userId: true, date: true, checkInAt: true, checkOutAt: true } }),
    prisma.attendanceRecord.findFirst({ where: base, orderBy: { date: 'asc' }, select: { date: true } }),
    prisma.employeeSalary.findMany({ where: base, select: { userId: true, weeklyOff: true } }),
    prisma.payrollSettings.findUnique({ where: { organizationId: req.orgId }, select: { weeklyOff: true } }),
    holidaysBetween(req.orgId, p.from, p.to),
  ])
  const days = Array.from({ length: daysBetween(p.from, p.to) + 1 }, (_, i) => {
    const iso = addDays(p.from, i)
    return { iso, weekday: toDbDate(iso).getUTCDay() }
  })
  const offOf = new Map(own.filter((s) => s.weeklyOff).map((s) => [s.userId, s.weeklyOff]))
  const trackingFrom = isoDate(first?.date) // attendance counts from the first check-in ever
  const byType = groups({ days: 0 })
  const months = byMonth(p, ['leave'])

  const people = users.map((u) => {
    const weeklyOff = offOf.get(u.id) ?? rules?.weeklyOff ?? DEFAULT_SETTINGS.weeklyOff
    const mine = leaves.filter((l) => l.userId === u.id).map((l) => ({ ...l, from: isoDate(l.from), to: isoDate(l.to) }))
    const present = new Map(records.filter((r) => r.userId === u.id).map((r) => [isoDate(r.date), r]))
    const row = { id: u.id, name: u.name, department: u.department, leave: 0, present: present.size, expected: 0, attended: 0, minutes: 0, complete: 0 }
    for (const r of present.values()) {
      if (!r.checkOutAt) continue
      row.minutes += Math.max(0, (r.checkOutAt - r.checkInAt) / 60000)
      row.complete += 1
    }
    for (const day of days) {
      if (day.iso < u.joined || (u.left && day.iso > u.left) || !isWorkingDay(day, weeklyOff, holidays)) continue
      let away = 0
      for (const l of mine) {
        if (l.from > day.iso || l.to < day.iso) continue
        const part = Math.min(1 - away, l.duration === 'half_day' ? 0.5 : 1)
        if (part <= 0) continue
        away += part
        byType.at(l.type).days += part
        const m = months.at(day.iso)
        if (m) m.leave += part
      }
      row.leave += away
      if (trackingFrom && day.iso >= trackingFrom && day.iso < p.today && employedOn(day.iso)(u)) {
        row.expected += 1 - away
        if (present.has(day.iso)) row.attended += 1 - away
      }
    }
    return row
  })
  return { people, leaveTypes: byType.list().sort((a, b) => b.days - a.days), leaveMonths: months.rows(), tracked: !!trackingFrom }
}

const payrollIn = (req, p) =>
  prisma.payslip.findMany({
    where: { organizationId: req.orgId, OR: p.months.map((m) => ({ year: Number(m.slice(0, 4)), month: Number(m.slice(5)) })) },
    select: { year: true, month: true, status: true, grossEarnings: true, totalDeductions: true, netPay: true, lopDays: true, lopAmount: true, user: { select: { name: true, profile: { select: { department: true } } } } },
    orderBy: [{ year: 'asc' }, { month: 'asc' }, { user: { name: 'asc' } }],
  })
const slipMonth = (s) => `${s.year}-${String(s.month).padStart(2, '0')}`

const payroll = async (req, p) => {
  const slips = p.months.length ? await payrollIn(req, p) : []
  const months = byMonth(p, ['gross', 'net', 'slips'])
  for (const s of slips) {
    const m = months.at(slipMonth(s))
    if (!m) continue
    m.gross += num(s.grossEarnings)
    m.net += num(s.netPay)
    m.slips += 1
  }
  return {
    gross: sumOf(slips, (s) => num(s.grossEarnings)),
    net: sumOf(slips, (s) => num(s.netPay)),
    deductions: sumOf(slips, (s) => num(s.totalDeductions)),
    lopDays: sumOf(slips, (s) => num(s.lopDays)),
    slips: slips.length,
    months: months.rows(),
  }
}

const seesHr = (req) => can(req, 'hr.view')
const seesAttendance = (req) => can(req, 'attendance.view')

const people = async (req, p) => {
  const users = await loadUsers(req.orgId)
  const [days, pay] = await Promise.all([
    seesHr(req) || seesAttendance(req) ? loadDays(req, p, users) : null,
    can(req, 'payroll.view') ? payroll(req, p) : null,
  ])
  const attended = days?.people.filter((x) => x.expected > 0 || x.present > 0) ?? []
  const expected = attended.reduce((s, x) => s + x.expected, 0)
  const complete = attended.reduce((s, x) => s + x.complete, 0)
  return {
    headcount: seesHr(req) ? headcount(users, p) : null,
    leave: seesHr(req)
      ? {
          days: sumOf(days.people, (x) => x.leave),
          types: days.leaveTypes.map(({ key, days: n }) => ({ type: key, days: n })),
          months: days.leaveMonths,
          people: days.people.filter((x) => x.leave).map((x) => ({ id: x.id, name: x.name, days: x.leave })).sort((a, b) => b.days - a.days),
        }
      : null,
    attendance: seesAttendance(req)
      ? {
          tracked: days.tracked,
          rate: share(attended.reduce((s, x) => s + x.attended, 0), expected),
          averageHours: complete ? round1(attended.reduce((s, x) => s + x.minutes, 0) / complete / 60) : null,
          people: attended
            .map((x) => ({
              id: x.id,
              name: x.name,
              present: x.present,
              expected: x.expected,
              rate: share(x.attended, x.expected),
              averageHours: x.complete ? round1(x.minutes / x.complete / 60) : null,
            }))
            .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name)),
        }
      : null,
    payroll: pay,
  }
}

const employeesCsv = async (req) => [
  ['Name', 'Designation', 'Department', 'Employment type', 'Status', 'Joined', 'Last working day', 'Exit type', 'Active account'],
  ...(await loadUsers(req.orgId)).map((u) => [u.name, u.designation, u.department, u.type, u.status, u.joined, u.left, u.exitType, u.isActive ? 'yes' : 'no']),
]

const leaveCsv = async (req, p) => {
  const rows = await prisma.leaveRequest.findMany({
    where: { organizationId: req.orgId, from: { lte: toDbDate(p.to) }, to: { gte: toDbDate(p.from) } },
    select: { type: true, duration: true, from: true, to: true, days: true, status: true, reason: true, user: { select: { name: true } }, reviewedBy: { select: { name: true } } },
    orderBy: { from: 'asc' },
  })
  return [
    ['Name', 'Type', 'From', 'To', 'Days', 'Half day', 'Status', 'Reviewed by', 'Reason'],
    ...rows.map((l) => [l.user.name, l.type, isoDate(l.from), isoDate(l.to), num(l.days), l.duration === 'half_day' ? 'yes' : 'no', l.status, l.reviewedBy?.name, l.reason]),
  ]
}

const attendanceCsv = async (req, p) => {
  const { people: rows } = await loadDays(req, p, await loadUsers(req.orgId))
  return [
    ['Name', 'Department', 'Days checked in', 'Working days expected', 'Attendance %', 'Average hours a day', 'Days without a check-out'],
    ...rows
      .filter((x) => x.expected || x.present)
      .map((x) => [x.name, x.department, x.present, x.expected, share(x.attended, x.expected), x.complete ? round1(x.minutes / x.complete / 60) : '', x.present - x.complete]),
  ]
}

const payrollCsv = async (req, p) => [
  ['Month', 'Name', 'Department', 'Gross', 'Deductions', 'Net pay', 'Loss of pay days', 'Loss of pay', 'Slip'],
  ...(p.months.length ? await payrollIn(req, p) : []).map((s) => [slipMonth(s), s.user.name, s.user.profile?.department, num(s.grossEarnings), num(s.totalDeductions), num(s.netPay), num(s.lopDays), num(s.lopAmount), s.status]),
]

// ---------- Inventory ----------

const RECEIVED = ['receipt', 'po_receipt']
const ordersIn = (req, p) =>
  prisma.purchaseOrder.findMany({
    where: { organizationId: req.orgId, orderDate: dates(p), status: { in: ['sent', 'partially_received', 'received'] } },
    select: { number: true, status: true, orderDate: true, expectedDate: true, subtotal: true, taxTotal: true, total: true, supplier: { select: { id: true, name: true } }, location: { select: { name: true } } },
    orderBy: { orderDate: 'asc' },
  })

const stock = async (req, p) => {
  const [now, movements, orders] = await Promise.all([
    inventory.overview(req),
    prisma.stockMovement.findMany({
      where: { organizationId: req.orgId, type: { in: [...RECEIVED, 'issue'] }, createdAt: instants(p) },
      select: { type: true, quantity: true, unitCost: true, createdAt: true, item: { select: { id: true, name: true, unit: true, avgCost: true } } },
    }),
    ordersIn(req, p),
  ])
  const months = byMonth(p, ['received', 'used'])
  const items = groups({ unit: '', quantity: 0, value: 0 })
  const totals = { received: 0, used: 0 }
  for (const m of movements.filter((x) => within(p)(x.createdAt))) {
    const quantity = Math.abs(num(m.quantity))
    const value = quantity * num(m.unitCost ?? m.item.avgCost)
    const kind = m.type === 'issue' ? 'used' : 'received'
    totals[kind] += value
    const row = months.at(p.localDay(m.createdAt))
    if (row) row[kind] += value
    if (kind === 'received') continue
    const item = items.at(m.item.id, m.item.name)
    item.unit = m.item.unit
    item.quantity += quantity
    item.value += value
  }
  const suppliers = groups({ orders: 0, total: 0 })
  for (const o of orders) {
    const s = suppliers.at(o.supplier.id, o.supplier.name)
    s.orders += 1
    s.total += num(o.total)
  }
  return {
    totals: { received: round2(totals.received), used: round2(totals.used), ordered: sumOf(orders, (o) => num(o.total)), orders: orders.length },
    months: months.rows(),
    now: { stockValue: now.stats.stockValue, stockItems: now.stats.stockItems, low: now.stats.lowStock, out: now.stats.outOfStock, locations: now.valueByLocation },
    items: items.list().map((i) => ({ ...i, quantity: Math.round(i.quantity * 1000) / 1000, value: round2(i.value) })).sort((a, b) => b.value - a.value || b.quantity - a.quantity),
    suppliers: suppliers.list().map((s) => ({ ...s, total: round2(s.total) })).sort((a, b) => b.total - a.total),
  }
}

const ordersCsv = async (req, p) => [
  ['Number', 'Date', 'Supplier', 'Deliver to', 'Expected', 'Subtotal', 'GST', 'Total', 'Status'],
  ...(await ordersIn(req, p)).map((o) => [o.number, isoDate(o.orderDate), o.supplier.name, o.location.name, isoDate(o.expectedDate), num(o.subtotal), num(o.taxTotal), num(o.total), o.status]),
]

// ---------- What each member can open ----------

// crm.view alone (HR, employees) only looks clients up; sales figures are for people who sell.
const SECTIONS = {
  sales: { allowed: (req) => can(req, 'crm.view') && (can(req, 'crm.manage') || can(req, 'crm.all')), load: sales },
  invoices: { allowed: (req) => can(req, 'invoices.view'), load: invoices },
  profit: { allowed: (req) => can(req, 'finance.view'), load: profit },
  work: { allowed: (req) => can(req, 'projects.view') || can(req, 'tasks.view'), load: work },
  people: { allowed: (req) => seesHr(req) || seesAttendance(req) || can(req, 'payroll.view'), load: people },
  inventory: { allowed: (req) => can(req, 'inventory.view'), load: stock },
}

// `now`: a list as it stands today, whatever the period. `rows` gives a table; `file` a whole CSV.
const DOWNLOADS = [
  { key: 'deals', section: 'sales', label: 'Deals', description: 'Deals added or closed in the period', rows: dealsCsv },
  { key: 'proposals', section: 'sales', needs: 'proposals.view', label: 'Proposals', description: 'Sent in the period, with the answer', rows: proposalsCsv },
  { key: 'invoices', section: 'invoices', label: 'Invoice register', description: 'With taxable value, CGST, SGST and IGST', rows: invoicesCsv },
  { key: 'payments', section: 'invoices', label: 'Payments received', description: 'With TDS, mode and reference', rows: paymentsCsv },
  { key: 'receivables', section: 'invoices', now: true, label: 'Unpaid invoices', description: 'Who owes what, and how late', rows: receivablesCsv },
  { key: 'profit-by-month', section: 'profit', label: 'Profit, cash & GST by month', description: 'One row per month', rows: profitCsv },
  { key: 'profit-by-project', section: 'profit', label: 'Profit by client & project', description: 'Revenue, costs, margin and budget', file: async (req, p) => finance.ledgerCsv(await ledger(req, { from: p.from, to: p.to })) },
  { key: 'expenses', section: 'profit', label: 'Expenses', description: 'Company expenses and claims', file: (req, p) => finance.expensesCsv(req, { from: p.from, to: p.to }) },
  { key: 'vendor-bills', section: 'profit', label: 'Vendor bills', description: 'With GST, TDS and what is left to pay', file: (req, p) => finance.billsCsv(req, { from: p.from, to: p.to }) },
  { key: 'tasks', section: 'work', needs: 'tasks.view', label: 'Finished tasks', description: 'Who finished what, and when it was planned', rows: tasksCsv },
  { key: 'projects', section: 'work', needs: 'projects.view', label: 'Projects', description: 'Status, progress, due date and tasks', rows: projectsCsv },
  { key: 'employees', section: 'people', needs: 'hr.view', now: true, label: 'Employees', description: 'Department, joining and leaving dates', rows: employeesCsv },
  { key: 'leave', section: 'people', needs: 'hr.view', label: 'Leave', description: 'Every request in the period', rows: leaveCsv },
  { key: 'attendance', section: 'people', needs: 'attendance.view', label: 'Attendance', description: 'Days in and average hours per person', rows: attendanceCsv },
  { key: 'payroll', section: 'people', needs: 'payroll.view', label: 'Salary register', description: 'Gross, deductions and net pay per slip', rows: payrollCsv },
  { key: 'stock', section: 'inventory', now: true, label: 'Stock on hand', description: 'Quantity and value by location', file: async (req) => (await inventory.exportItems(req)).content },
  { key: 'stock-movements', section: 'inventory', label: 'Stock movements', description: 'Everything received, used or moved', file: async (req, p) => (await inventory.exportMovements(req, { from: p.from, to: p.to })).content },
  { key: 'purchase-orders', section: 'inventory', label: 'Purchase orders', description: 'Ordered in the period', rows: ordersCsv },
]
export const DOWNLOAD_KEYS = DOWNLOADS.map((d) => d.key)
export const SECTION_KEYS = Object.keys(SECTIONS)

const canDownload = (req, d) => SECTIONS[d.section].allowed(req) && (!d.needs || can(req, d.needs))
const denied = () => new ApiError(403, "You don't have access to this report")

/** The sections and downloads this member can open. */
export const options = (req) => ({
  sections: SECTION_KEYS.filter((key) => SECTIONS[key].allowed(req)),
  downloads: DOWNLOADS.filter((d) => canDownload(req, d)).map(({ key, section, label, description, now }) => ({ key, section, label, description, now: !!now })),
  maxMonths: MAX_MONTHS,
})

export const section = async (req, key, q) => {
  if (!SECTIONS[key].allowed(req)) throw denied()
  const p = await loadPeriod(req, q)
  return { period: { from: p.from, to: p.to, today: p.today, previous: p.previous }, report: await SECTIONS[key].load(req, p) }
}

export const download = async (req, key, q) => {
  const d = DOWNLOADS.find((x) => x.key === key)
  if (!canDownload(req, d)) throw denied()
  const p = await loadPeriod(req, q)
  const content = d.file ? await d.file(req, p) : finance.csv(await d.rows(req, p))
  return {
    name: d.now ? `${key}-${p.today}.csv` : `${key}-${p.from.slice(0, 7)}-to-${p.to.slice(0, 7)}.csv`,
    // One byte order mark, so Excel reads ₹ and names correctly (some exports already add it).
    content: `\uFEFF${content.replace(/^\uFEFF/, '')}`,
  }
}
