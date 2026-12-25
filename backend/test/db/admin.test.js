import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import prisma from '../../src/libs/prisma.js'
import errorHandler from '../../src/middleware/errorHandler.js'
import routes from '../../src/routes/index.js'
import { saveAdmin } from '../../src/services/admin.service.js'
import { registerOrganization } from '../../src/services/auth.service.js'
import { recordError } from '../../src/services/systemError.service.js'
import { codeAt, encryptSecret, generateSecret, stepAt } from '../../src/utils/totp.js'

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty, migrated database made for tests')

const run = Date.now()
const EMAIL = `admin-${run}@example.com`
const secret = generateSecret()
const save = (password = 'admin-password1') => saveAdmin({ email: EMAIL, name: 'Admin', password, encryptedSecret: encryptSecret(secret), totpLastStep: null })
const freshCode = async () => {
  await prisma.platformAdmin.update({ where: { email: EMAIL }, data: { totpLastStep: null } })
  return codeAt(secret, stepAt())
}

let server, base, org, visitor = 0
before(async () => {
  for (const [code, price] of [['free', 0], ['pro', 999]]) {
    await prisma.plan.upsert({ where: { code }, create: { code, name: code, priceMonthly: price }, update: {} })
  }
  org = await registerOrganization({ organization: { name: `Acme_${run}` }, user: { name: 'Asha', email: `asha-${run}@example.com`, password: 'password1' }, planCode: 'pro' })
  await save()
  const app = express().use(express.json(), cookieParser()).use('/api', routes)
  app.get('/boom/:token', () => { throw new TypeError('private@customer.com owes 5000') })
  app.use(errorHandler)
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server.close()
  await prisma.$disconnect()
})

const call = async (method, path, { body, cookie } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': `203.0.113.${visitor}`, ...(cookie ? { Cookie: cookie } : {}) },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, text, body: text ? JSON.parse(text) : null, setCookie: res.headers.get('set-cookie') }
}
const signIn = async (over = {}) => call('POST', '/api/admin/login', { body: { email: EMAIL, password: 'admin-password1', code: await freshCode(), ...over } })
const session = async () => (await signIn()).setCookie.split(';')[0]

test('signing in needs the email, password and code, and never says which was wrong', async () => {
  visitor++
  const bad = [await signIn({ password: 'nope' }), await signIn({ code: '000000' }), await signIn({ email: 'nobody@example.com' })]
  assert.deepEqual(bad.map((r) => r.status), [401, 401, 401])
  assert.equal(new Set(bad.map((r) => r.text)).size, 1)
  const good = await signIn()
  assert.equal(good.status, 200)
  assert.match(good.setCookie, /HttpOnly/)
  assert.match(good.setCookie, /SameSite=Strict/)
  assert.match(good.setCookie, /Path=\/api\/admin/)
  assert.doesNotMatch(good.text, /password|totp/i)
})

test('each code works once, also when sent twice at once', async () => {
  visitor++
  const body = { email: EMAIL, password: 'admin-password1', code: await freshCode() }
  const results = await Promise.all([1, 2].map(() => call('POST', '/api/admin/login', { body })))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401])
})

test('no one else gets in: signed out, an organization’s owner, or an owner’s session in the admin cookie', async () => {
  visitor++
  const member = (await call('POST', '/api/auth/login', { body: { email: org.email, password: 'password1' } })).setCookie.split(';')[0]
  const paths = ['/me', '/overview', '/organizations', `/organizations/${org.organizationId}`, '/health', '/log']
  for (const cookie of [undefined, member, member.replace('zecroo_token', 'zecroo_admin')]) {
    for (const path of paths) assert.equal((await call('GET', `/api/admin${path}`, { cookie })).status, 401, path)
  }
  // Nor the other way round.
  const admin = (await session()).replace('zecroo_admin', 'zecroo_token')
  assert.equal((await call('GET', '/api/auth/me', { cookie: admin })).status, 401)
})

test('ten failures lock the account for that visitor', async () => {
  visitor++
  for (let i = 0; i < 10; i++) assert.equal((await signIn({ password: 'nope' })).status, 401)
  assert.equal((await signIn()).status, 429)
})

test('resetting or switching off the account ends its sessions', async () => {
  visitor++
  const cookie = await session()
  assert.equal((await call('GET', '/api/admin/me', { cookie })).status, 200)
  await save('another-password1')
  assert.equal((await call('GET', '/api/admin/me', { cookie })).status, 401)
  await save()
  const again = await session()
  await prisma.platformAdmin.update({ where: { email: EMAIL }, data: { isActive: false } })
  assert.equal((await call('GET', '/api/admin/me', { cookie: again })).status, 401)
  await save()
})

test('organizations: search, filters and the overview agree', async () => {
  visitor++
  const cookie = await session()
  const list = async (query) => (await call('GET', `/api/admin/organizations?${query}`, { cookie })).body
  const mine = `q=${encodeURIComponent(`acme_${run}`)}`
  const found = await list(mine)
  assert.deepEqual([found.total, found.organizations[0].owner.email, found.organizations[0].members], [1, org.email, 1])
  assert.equal((await list(`q=${encodeURIComponent(org.email)}`)).total, 1)
  assert.equal((await list(`${mine}&plan=free`)).total, 0)
  assert.equal((await list('q=%25%25')).total, 0) // typed "%%" is not a wildcard
  assert.equal((await call('GET', '/api/admin/organizations?view=nope', { cookie })).status, 400)

  const before = (await call('GET', '/api/admin/overview', { cookie })).body
  assert.equal((await list('view=all')).total, before.organizations.total)
  const old = new Date(Date.now() - 40 * 86400000)
  await prisma.organization.update({ where: { id: org.organizationId }, data: { createdAt: old, currentPeriodEnd: old } })
  await prisma.user.update({ where: { id: org.id }, data: { lastLoginAt: old } })
  const now = (await call('GET', '/api/admin/overview', { cookie })).body
  assert.deepEqual([now.organizations.quiet - before.organizations.quiet, now.organizations.trialEnded - before.organizations.trialEnded], [1, 1])
  assert.equal(now.signups.reduce((s, w) => s + w.count, 0), before.signups.reduce((s, w) => s + w.count, 0))
  assert.equal((await list(`${mine}&view=quiet`)).total, 1)
  assert.equal((await list(`${mine}&view=trial_ended`)).total, 1)
})

test('an organization shows counts, never contents, and opening it is logged', async () => {
  visitor++
  const cookie = await session()
  const { organizationId } = org
  const client = await prisma.client.create({ data: { organizationId, name: 'SECRET client' } })
  await prisma.invoice.create({
    data: { organizationId, clientId: client.id, title: 'SECRET title', issueDate: new Date(), dueDate: new Date(), placeOfSupply: 'Goa', items: [], total: 987654, token: `t${run}` },
  })
  await prisma.employeeSalary.create({ data: { organizationId, userId: org.id, amounts: { basic: 987654 } } })
  const res = await call('GET', `/api/admin/organizations/${organizationId}`, { cookie })
  assert.equal(res.status, 200)
  assert.doesNotMatch(res.text, /SECRET|987654|\$2b\$|password/)
  assert.equal(res.body.modules.find((m) => m.label === 'Invoices').total, 1)
  assert.equal(res.body.memberList.length, 1)
  const { entries } = (await call('GET', '/api/admin/log', { cookie })).body
  assert.deepEqual([entries[0].action, entries[0].organizationId], ['opened_organization', organizationId])
  assert.ok(entries.some((e) => e.action === 'sign_in_failed'))
})

test('errors are counted by kind, without the message or the address', async () => {
  visitor++
  for (let i = 0; i < 2; i++) assert.equal((await call('GET', '/boom/private-token')).status, 500)
  await recordError('email', 'SMTP', Object.assign(new Error('550 private@customer.com'), { code: 'EENVELOPE', responseCode: 550 }))
  await new Promise((r) => setTimeout(r, 300)) // recorded after the response
  const res = await call('GET', '/api/admin/health', { cookie: await session() })
  assert.doesNotMatch(res.text, /private|5000/)
  const boom = res.body.errors.filter((e) => e.source === 'GET /boom/:token')
  assert.deepEqual(boom.map((e) => [e.kind, e.error]), [['server', 'TypeError']])
  assert.ok(boom[0].count >= 2)
  assert.ok(res.body.errors.some((e) => e.error === 'Error EENVELOPE 550'))
})
