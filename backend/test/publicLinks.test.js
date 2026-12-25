import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'
import env from '../src/config/env.js'
import { publicLinkLimiter } from '../src/middleware/rateLimit.js'

const withServer = async (run) => {
  const app = express().get('/:token', publicLinkLimiter(2, 10), (req, res) => res.sendStatus(200))
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const hit = async (token, ip) => (await fetch(`http://127.0.0.1:${server.address().port}/${token}`, { headers: ip ? { 'X-Real-IP': ip } : {} })).status
  await run(hit).finally(() => server.close())
}

test('visitors are limited one by one when their address is known', () =>
  withServer(async (hit) => {
    assert.deepEqual([await hit('a', '203.0.113.1'), await hit('b', '203.0.113.1'), await hit('a', '203.0.113.1')], [200, 200, 429])
    assert.equal(await hit('a', '203.0.113.2'), 200)
  }))

test('without addresses, a busy link doesn’t block the others', async () => {
  const header = env.CLIENT_IP_HEADER
  env.CLIENT_IP_HEADER = ''
  try {
    await withServer(async (hit) => {
      for (let i = 0; i < 10; i++) assert.equal(await hit('busy'), 200)
      assert.equal(await hit('busy'), 429)
      assert.equal(await hit('other'), 200)
    })
  } finally {
    env.CLIENT_IP_HEADER = header
  }
})
