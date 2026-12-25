import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import bcrypt from 'bcrypt'
import cookieParser from 'cookie-parser'
import express from 'express'
import jwt from 'jsonwebtoken'
import prisma from '../src/libs/prisma.js'
import errorHandler from '../src/middleware/errorHandler.js'
import authRoutes from '../src/routes/auth.routes.js'
import { signResetToken } from '../src/utils/tokens.js'

// The real routes over HTTP, with the user table replaced by one row in memory.

const HASH = bcrypt.hashSync('old-password1', 4)
let row
const matches = (where) => Object.entries(where).every(([k, v]) => row[k] === v)
const table = {
  findUnique: async ({ where }) => (matches(where) ? { ...row } : null),
  update: async ({ data }) => ({ ...Object.assign(row, data) }),
  updateMany: async ({ where, data }) => {
    if (!matches(where)) return { count: 0 }
    Object.assign(row, data)
    return { count: 1 }
  },
}
Object.defineProperty(prisma, 'user', { value: table, configurable: true })

let server, base, visitor = 0, ip
before(async () => {
  const app = express().use(express.json(), cookieParser()).use('/auth', authRoutes).use(errorHandler)
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  base = `http://127.0.0.1:${server.address().port}/auth`
})
after(() => server.close())

beforeEach(() => {
  ip = `203.0.113.${++visitor}` // each test is a new visitor, so limits don't carry over
  row = {
    id: 'u1', organizationId: 'o1', roleId: 'r1', name: 'Asha Rao', email: `asha${visitor}@example.com`, password: HASH, isActive: true,
    role: { id: 'r1', name: 'Owner', isSystem: true, permissions: [] },
    organization: { id: 'o1', name: 'Acme', plan: { id: 'p1', name: 'Free', priceMonthly: 0 } },
  }
})

const call = async (method, path, body, cookie) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': ip, ...(cookie ? { Cookie: cookie } : {}) },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] }
}
const login = (password) => call('POST', '/login', { email: row.email, password })
const me = (cookie) => call('GET', '/me', undefined, cookie)

test('a session works, and never shows the password hash or its stamp', async () => {
  const res = await me((await login('old-password1')).cookie)
  assert.equal(res.status, 200)
  assert.doesNotMatch(JSON.stringify(res.body), /\$2b\$|passwordStamp/)
})

test('changing the password keeps this device and signs out the others', async () => {
  const here = (await login('old-password1')).cookie
  const other = (await login('old-password1')).cookie
  assert.equal((await call('POST', '/change-password', { currentPassword: 'wrong', newPassword: 'new-password1' }, here)).status, 400)
  const changed = await call('POST', '/change-password', { currentPassword: 'old-password1', newPassword: 'new-password1' }, here)
  assert.equal(changed.status, 200)
  assert.equal((await me(changed.cookie)).status, 200)
  assert.equal((await me(other)).status, 401)
  assert.equal((await login('old-password1')).status, 401)
  assert.equal((await login('new-password1')).status, 200)
})

test('changing the password needs a session', async () => {
  assert.equal((await call('POST', '/change-password', { currentPassword: 'old-password1', newPassword: 'new-password1' })).status, 401)
})

test('a reset link works once and ends existing sessions', async () => {
  const session = (await login('old-password1')).cookie
  const token = signResetToken(row)
  assert.equal((await call('POST', '/reset-password', { token, password: 'short' })).status, 400)
  assert.equal((await call('POST', '/reset-password', { token, password: 'new-password1' })).status, 200)
  assert.equal((await call('POST', '/reset-password', { token, password: 'another-pass1' })).status, 410)
  assert.equal((await me(session)).status, 401)
  assert.equal((await login('new-password1')).status, 200)
})

test('two submits of one reset link at the same moment: only one wins', async () => {
  const token = signResetToken(row)
  const results = await Promise.all(['first-pass1', 'second-pass1'].map((password) => call('POST', '/reset-password', { token, password })))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 410])
})

test('forged, expired and session tokens can’t reset a password', async () => {
  const session = (await login('old-password1')).cookie.split('=')[1]
  const expired = jwt.sign({ sub: 'u1' }, `test-secret:password-reset:${HASH}`, { expiresIn: -1 })
  const forged = jwt.sign({ sub: 'u1' }, 'test-secret')
  for (const token of [session, expired, forged, 'nonsense']) {
    assert.equal((await call('POST', '/reset-password', { token, password: 'new-password1' })).status, 410)
  }
  assert.equal(row.password, HASH)
})

test('a reset link is not a session, and a deactivated member can’t use one', async () => {
  const token = signResetToken(row)
  assert.equal((await me(`zecroo_token=${token}`)).status, 401)
  row.isActive = false
  assert.equal((await call('POST', '/reset-password', { token, password: 'new-password1' })).status, 410)
})

test('asking for a link answers the same whether or not the account exists', async () => {
  const known = await call('POST', '/forgot-password', { email: row.email })
  const unknown = await call('POST', '/forgot-password', { email: 'nobody@example.com' })
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body])
})

test('ten failed logins lock that account for that visitor only', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await login('wrong')).status, 401)
  assert.equal((await login('old-password1')).status, 429)
  ip = '198.51.100.7' // someone else on another connection
  assert.equal((await login('old-password1')).status, 200)
})

test('successful logins don’t use up the limit', async () => {
  for (let i = 0; i < 15; i++) assert.equal((await login('old-password1')).status, 200)
})
