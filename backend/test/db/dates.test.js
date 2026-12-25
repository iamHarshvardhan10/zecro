import assert from 'node:assert/strict'
import { after, before, mock, test } from 'node:test'
import prisma from '../../src/libs/prisma.js'
import { registerOrganization } from '../../src/services/auth.service.js'
import * as finance from '../../src/services/finance.service.js'
import * as reports from '../../src/services/financeReports.service.js'
import * as overview from '../../src/services/overview.service.js'
import * as projects from '../../src/services/project.service.js'
import * as proposals from '../../src/services/proposal.service.js'

// 1:30 am on 1 January 2027 in India, still 31 December 2026 in UTC.
const NOW = new Date('2026-12-31T20:00:00Z')
const day = (iso) => new Date(`${iso}T00:00:00Z`)
const everything = { has: () => true }
let n = 0

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty, migrated database made for tests')

before(async () => {
  await prisma.plan.upsert({ where: { code: 'free' }, create: { code: 'free', name: 'Free', priceMonthly: 0 }, update: {} })
  mock.timers.enable({ apis: ['Date'], now: NOW })
})
after(async () => {
  mock.timers.reset()
  await prisma.$disconnect()
})

const setup = async (timeZone = 'Asia/Kolkata') => {
  const user = await registerOrganization({
    organization: { name: `Dates ${++n}` },
    user: { name: 'Asha Rao', email: `dates${n}-${process.pid}@example.com`, password: 'password1' },
    planCode: 'free',
  })
  const organizationId = user.organizationId
  await prisma.organization.update({ where: { id: organizationId }, data: { timeZone } })
  const client = await prisma.client.create({ data: { organizationId, name: 'Client' } })
  return { organizationId, client, req: { orgId: organizationId, org: user.organization, user, permissions: everything } }
}

const newProposal = async ({ req, client, organizationId }, over = {}) => {
  const template = await prisma.documentTemplate.create({
    data: { organizationId, name: 'Proposal', category: 'proposal', page: {}, content: '<p><span data-field="proposal_date" data-label="Date">[Date]</span></p>' },
  })
  return proposals.create(req, { title: 'Site', clientId: client.id, templateId: template.id, items: [{ description: 'Work', quantity: 1, rate: 1000, discountPct: 0, gstRate: 18 }], ...over })
}

test('a proposal made after midnight has today’s date, year and validity', async () => {
  const ctx = await setup()
  const p = await newProposal(ctx)
  assert.equal(p.number, 'PRO-2027-001')
  assert.equal(p.validUntil, '2027-01-31')
  const doc = await prisma.document.findUnique({ where: { id: p.latest.documentId } })
  assert.match(doc.content, /1 January 2027/)
})

test('proposals expire when the organization’s own day ends', async () => {
  const india = await setup()
  const london = await setup('Europe/London')
  const make = async (ctx) => {
    const p = await newProposal(ctx, { validUntil: '2026-12-31' })
    await prisma.proposal.update({ where: { id: p.id }, data: { status: 'sent' } })
    return p.id
  }
  const [a, b] = [await make(india), await make(london)]
  assert.equal((await proposals.get(india.req, a)).status, 'expired')
  assert.equal((await proposals.get(london.req, b)).status, 'sent')
  await proposals.runProposalJob()
  const saved = async (id) => (await prisma.proposal.findUnique({ where: { id } })).status
  assert.deepEqual([await saved(a), await saved(b)], ['expired', 'sent'])
})

test('projects, bills and the overview are overdue from midnight', async () => {
  const { organizationId, req, client } = await setup()
  await prisma.project.create({ data: { organizationId, name: 'Late', status: 'active', dueDate: day('2026-12-31'), leadId: req.user.id } })
  await prisma.vendorBill.create({
    data: { organizationId, vendorName: 'Vendor', description: 'Hosting', category: 'software', billDate: day('2026-12-01'), dueDate: day('2026-12-31'), subtotal: 100, total: 100 },
  })
  await prisma.invoice.create({
    data: { organizationId, clientId: client.id, title: 'Work', status: 'sent', number: 'X', issueDate: day('2026-12-01'), dueDate: day('2026-12-31'), placeOfSupply: 'Goa', items: [], total: 500, token: `dates-${n}-${process.pid}` },
  })
  assert.equal((await projects.list(req)).projects[0].isOverdue, true)
  assert.equal((await finance.listBills(req, {}))[0].overdue, true)
  const money = await reports.overview(req, {})
  assert.deepEqual([money.payables.overdue, money.receivables.overdue], [100, 500])
  assert.equal(money.months.at(-1).month, '2027-01')
  const home = await overview.overview(req)
  assert.match(JSON.stringify(home), /"daysOverdue":1\b/)
  assert.match(JSON.stringify(home), /"isOverdue":true/)
})

test('a claim paid back after midnight counts in the new month', async () => {
  const { organizationId, req } = await setup()
  await prisma.expense.create({
    data: { organizationId, kind: 'claim', status: 'reimbursed', reimbursedAt: NOW, date: day('2026-12-10'), description: 'Taxi', category: 'travel', amount: 300, total: 300, submittedById: req.user.id },
  })
  const [december, january] = (await reports.monthly(organizationId)).slice(-2)
  assert.deepEqual([december.cashOut, january.cashOut], [0, 300])
})
