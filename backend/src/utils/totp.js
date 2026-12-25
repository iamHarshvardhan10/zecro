import crypto from 'node:crypto'
import env from '../config/env.js'

// Codes from an authenticator app (TOTP, RFC 6238): 6 digits, a new one every 30 seconds.

const STEP_SECONDS = 30
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** A new key, in base32 as authenticator apps take it. */
export const generateSecret = () => [...crypto.randomBytes(32)].map((b) => ALPHABET[b & 31]).join('')

const decodeBase32 = (text) => {
  const bits = [...text].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))
}

export const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = crypto.createHmac('sha1', decodeBase32(secret)).update(counter).digest()
  const offset = hmac[19] & 15
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

export const stepAt = (ms = Date.now()) => Math.floor(ms / 1000 / STEP_SECONDS)

/** The time step a code belongs to (now, or one either side for clocks that differ), or null. */
export const matchingStep = (secret, code, now = Date.now()) => {
  if (!/^\d{6}$/.test(code)) return null
  const current = stepAt(now)
  return [current, current - 1, current + 1].find((s) => crypto.timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(code))) ?? null
}

/** What a QR code for the app holds; most apps also open it as a link. */
export const setupUri = (secret, email) =>
  `otpauth://totp/${encodeURIComponent(`${env.APP_NAME} admin:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(`${env.APP_NAME} admin`)}`

// ---------- Storage: encrypted, so a copy of the database isn't enough to make codes ----------

const key = Buffer.from(crypto.hkdfSync('sha256', env.JWT_SECRET, '', 'platform-admin-totp', 32))

export const encryptSecret = (secret) => {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

export const decryptSecret = (stored) => {
  const raw = Buffer.from(stored, 'base64')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}
