import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import prisma from '../../src/libs/prisma.js'
import { registerOrganization } from '../../src/services/auth.service.js'
import { closeRenderer } from '../../src/services/documentRender.service.js'
import { orgToday } from '../../src/services/hr.service.js'
import * as invoices from '../../src/services/invoice.service.js'
import * as ops from '../../src/services/invoiceOps.service.js'
import * as payroll from '../../src/services/payroll.service.js'

// The real services against a throwaway, migrated Postgres:
//   TEST_DATABASE_URL=postgresql://… npm run test:db

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty, migrated database made for tests')

const items = [{ description: 'Work', quantity: 1, rate: 1000, discountPct: 0, gstRate: 18 }]
const day = (iso) => new Date(`${iso}T00:00:00Z`)
let n = 0

before(async () => {
  await prisma.plan.upsert({ where: { code: 'free' }, create: { code: 'free', name: 'Free', priceMonthly: 0 }, update: {} })
})
after(async () => {
  await closeRenderer()
  await prisma.$disconnect()
})

/** A new organization with one client, and a request made by its owner. */
const setup = async () => {
  const user = await registerOrganization({
    organization: { name: `Test ${++n}` },
    user: { name: 'Asha Rao', email: `asha${n}-${Date.now()}@example.com`, password: 'password1' },
    planCode: 'free',
  })
  const req = { orgId: user.organizationId, org: user.organization, user, permissions: new Set() }
  await invoices.updateSettings(req, { state: 'Maharashtra' })
  const client = await prisma.client.create({ data: { organizationId: req.orgId, name: 'Client', state: 'Maharashtra' } })
  const draft = (issueDate) => invoices.create(req, { clientId: client.id, items, issueDate })
  const issued = async (issueDate) => (await invoices.issue(req.orgId, (await draft(issueDate)).id)).number
  const schedule = (over) => ops.createRecurring(req, { clientId: client.id, title: 'Retainer', items, frequency: 'monthly', dueDays: 15, ...over })
  return { req, client, draft, issued, schedule }
}

test('dating an invoice back into last year doesn’t disturb this year’s numbers', async () => {
  const { issued } = await setup()
  assert.equal(await issued('2027-03-10'), 'INV/2026-27/0001')
  assert.equal(await issued('2027-04-02'), 'INV/2027-28/0001')
  assert.equal(await issued('2027-03-31'), 'INV/2026-27/0002')
  assert.equal(await issued('2027-04-03'), 'INV/2027-28/0002')
})

test('an organization whose count was already reset gets going again', async () => {
  const { req, issued } = await setup()
  await issued('2027-04-02')
  await prisma.invoiceSettings.update({ where: { organizationId: req.orgId }, data: { numberFy: '2026-27', nextNumber: 2 } })
  assert.equal(await issued('2027-04-03'), 'INV/2027-28/0002')
})

test('issuing one invoice several times at once gives it one number', async () => {
  const { req, draft, issued } = await setup()
  const { id } = await draft('2026-12-01')
  const results = await Promise.all([1, 2, 3].map(() => invoices.issue(req.orgId, id)))
  assert.deepEqual(new Set(results.map((r) => r.number)), new Set(['INV/2026-27/0001']))
  assert.equal(await issued('2026-12-02'), 'INV/2026-27/0002')
})

test('two payments, or two credit notes, at once can’t exceed the invoice', async () => {
  const { req, draft } = await setup()
  const count = (r) => r.filter((x) => x.status === 'fulfilled').length
  const a = await invoices.issue(req.orgId, (await draft('2026-12-01')).id)
  assert.equal(count(await Promise.allSettled([1, 2].map(() => invoices.addPayment(req, a.id, { amount: 1180, mode: 'upi' })))), 1)
  assert.deepEqual([(await invoices.get(req, a.id)).amountPaid, (await invoices.get(req, a.id)).status], [1180, 'paid'])
  const b = await invoices.issue(req.orgId, (await draft('2026-12-01')).id)
  assert.equal(count(await Promise.allSettled([1, 2].map(() => invoices.createCreditNote(req, b.id, { reason: 'Mistake', full: true })))), 1)
  assert.equal((await invoices.get(req, b.id)).status, 'cancelled')
})

test('payments can be removed, and issued invoices can’t be edited or deleted', async () => {
  const { req, draft } = await setup()
  const inv = await invoices.issue(req.orgId, (await draft('2026-12-01')).id)
  const paid = await invoices.addPayment(req, inv.id, { amount: 500, mode: 'upi' })
  assert.equal(paid.status, 'partially_paid')
  assert.equal((await invoices.removePayment(req, paid.payments[0].id)).status, 'sent')
  await assert.rejects(invoices.update(req, inv.id, { title: 'x' }), { status: 409 })
  await assert.rejects(invoices.remove(req, inv.id), { status: 409 })
})

test('a schedule on the 31st comes back to the 31st', async () => {
  const { req, schedule } = await setup()
  const r = await schedule({ nextDate: '2026-01-31' })
  const dates = []
  for (let i = 0; i < 4; i++) dates.push((await ops.runRecurringNow(req, r.id)).recurring.nextDate)
  assert.deepEqual(dates, ['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
})

test('editing a schedule keeps its day unless the date changes', async () => {
  const { req, schedule } = await setup()
  const r = await schedule({ nextDate: '2026-01-31' })
  await ops.runRecurringNow(req, r.id)
  await ops.updateRecurring(req, r.id, { title: 'New name', nextDate: '2026-02-28' })
  assert.equal((await ops.runRecurringNow(req, r.id)).recurring.nextDate, '2026-03-31')
  await ops.updateRecurring(req, r.id, { nextDate: '2026-04-15' })
  assert.equal((await ops.runRecurringNow(req, r.id)).recurring.nextDate, '2026-05-15')
})

test('a schedule that fails stays due, and the others still run', async () => {
  const { req, schedule } = await setup()
  const bad = await schedule({ nextDate: '2026-12-01' })
  const good = await schedule({ nextDate: '2026-12-01' })
  await prisma.recurringInvoice.update({ where: { id: bad.id }, data: { items: [null] } }) // can't be priced
  await ops.runInvoiceJob(new Date('2026-12-01T06:00:00Z'))
  const rows = new Map((await prisma.recurringInvoice.findMany({ where: { organizationId: req.orgId } })).map((r) => [r.id, r]))
  assert.deepEqual([rows.get(bad.id).nextDate, rows.get(good.id).nextDate], [day('2026-12-01'), day('2027-01-01')])
  await prisma.recurringInvoice.update({ where: { id: bad.id }, data: { items } })
  await Promise.all([1, 2].map(() => ops.runInvoiceJob(new Date('2026-12-01T07:00:00Z')))) // two servers
  assert.equal(await prisma.invoice.count({ where: { recurringId: bad.id } }), 1)
})

test('schedules go by the date in India, not UTC', async () => {
  const { schedule } = await setup()
  const r = await schedule({ nextDate: '2027-04-01' })
  const made = () => prisma.invoice.findMany({ where: { recurringId: r.id } })
  await ops.runInvoiceJob(new Date('2027-03-31T18:00:00Z')) // 23:30 on 31 March in India
  assert.equal((await made()).length, 0)
  await ops.runInvoiceJob(new Date('2027-03-31T20:30:00Z')) // 02:00 on 1 April
  assert.deepEqual((await made()).map((i) => i.issueDate), [day('2027-04-01')])
})

test('an overdue reminder goes out once per step', async () => {
  const { req, client, draft } = await setup()
  await prisma.client.update({ where: { id: client.id }, data: { email: 'client@example.com' } })
  const inv = await invoices.issue(req.orgId, (await draft('2026-11-01')).id) // due 16 November
  const count = async () => (await prisma.invoice.findUnique({ where: { id: inv.id } })).reminderCount
  await ops.runInvoiceJob(new Date('2026-11-18T06:00:00Z'))
  assert.equal(await count(), 0)
  await ops.runInvoiceJob(new Date('2026-11-19T06:00:00Z'))
  await ops.runInvoiceJob(new Date('2026-11-19T07:00:00Z'))
  assert.equal(await count(), 1)
})

test('someone who left is paid up to their last day, even with their login off', async () => {
  const { req } = await setup()
  await payroll.setSalary(req, req.user.id, { amounts: { basic: 30000, pf: 1800 } })
  await prisma.employmentRecord.create({ data: { organizationId: req.orgId, userId: req.user.id, status: 'exited', lastWorkingDay: day('2026-06-10') } })
  await prisma.user.update({ where: { id: req.user.id }, data: { isActive: false } })
  const { rows } = await payroll.run(req, { year: 2026, month: 6 })
  assert.deepEqual([rows.length, rows[0].preview.lopDays, rows[0].preview.netPay], [1, 20, 8200])
  assert.equal((await payroll.run(req, { year: 2026, month: 7 })).rows.length, 0)
})

test('numbers carry on from another system, and can’t go back over used ones', async () => {
  const { req, issued } = await setup()
  const today = await orgToday(req.orgId)
  const fy = (await invoices.getSettings(req)).financialYear
  assert.equal((await invoices.updateSettings(req, { nextNumber: 246, cnNextNumber: 12 })).nextNumber, 246)
  assert.equal(await issued(today), `INV/${fy}/0246`)
  assert.equal(await issued(today), `INV/${fy}/0247`)
  const now = await invoices.getSettings(req)
  assert.deepEqual([now.nextNumber, now.cnNextNumber], [248, 12])
  await assert.rejects(invoices.updateSettings(req, { nextNumber: 247 }), /number 247 is already used/)
  await invoices.updateSettings(req, { prefix: 'A/', nextNumber: 300 })
  assert.equal(await issued(today), `A/${fy}/0300`)
  // Saving something else leaves the numbers alone.
  assert.equal((await invoices.updateSettings(req, { dueDays: 7 })).nextNumber, 301)
})
