import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeAt, decryptSecret, encryptSecret, generateSecret, matchingStep, stepAt } from '../src/utils/totp.js'

test('codes match the RFC 6238 examples, so any authenticator app works', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' // "12345678901234567890"
  assert.equal(codeAt(secret, stepAt(59_000)), '287082')
  assert.equal(codeAt(secret, stepAt(1111111109_000)), '081804')
  assert.equal(codeAt(secret, stepAt(20000000000_000)), '353130')
})

test('a code works half a minute early or late, no more', () => {
  const secret = generateSecret()
  const now = 1_800_000_000_000
  const at = (steps) => matchingStep(secret, codeAt(secret, stepAt(now) + steps), now)
  assert.deepEqual([at(-1), at(0), at(1)], [-1, 0, 1].map((s) => stepAt(now) + s))
  assert.equal(at(-3), null)
  assert.equal(matchingStep(secret, 'abcdef', now), null)
})

test('keys are stored encrypted', () => {
  const secret = generateSecret()
  assert.ok(!encryptSecret(secret).includes(secret))
  assert.equal(decryptSecret(encryptSecret(secret)), secret)
})
