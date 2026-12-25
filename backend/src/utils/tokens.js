import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import env from '../config/env.js'

// Sessions and reset links are tied to the password they were made under, so changing the password
// ends every session and kills every reset link sent before it, with nothing extra to store.

const ALGORITHM = 'HS256'

/** Fingerprint of a password hash. Safe to cache and to put in a token: the hash can't be got back from it. */
export const passwordStamp = (passwordHash) =>
  crypto.createHmac('sha256', env.JWT_SECRET).update(passwordHash).digest('base64url').slice(0, 22)

// ---------- Sessions ----------

export const signAuthToken = (user) =>
  jwt.sign({ sub: user.id, pws: passwordStamp(user.password) }, env.JWT_SECRET, { algorithm: ALGORITHM, expiresIn: env.JWT_EXPIRES_IN })

// Returns { userId, stamp }, or null if the token is missing/invalid/expired. The stamp must still
// match the user's password: use authenticate() (auth.service.js), which checks it.
export const verifyAuthToken = (token) => {
  try {
    const { sub, pws } = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] })
    return sub && pws ? { userId: sub, stamp: pws } : null
  } catch {
    return null
  }
}

// ---------- Password reset links ----------

export const RESET_EXPIRY_MINUTES = 60

// The current hash is part of the key, so the link stops working once the password changes.
const resetKey = (passwordHash) => `${env.JWT_SECRET}:password-reset:${passwordHash}`

export const signResetToken = (user) =>
  jwt.sign({ sub: user.id }, resetKey(user.password), { algorithm: ALGORITHM, expiresIn: `${RESET_EXPIRY_MINUTES}m` })

/** Whose link it claims to be. Not verified yet: the user's hash is needed for that. */
export const readResetUserId = (token) => {
  const sub = jwt.decode(token)?.sub
  return typeof sub === 'string' ? sub : null
}

export const isValidResetToken = (token, user) => {
  try {
    return jwt.verify(token, resetKey(user.password), { algorithms: [ALGORITHM] }).sub === user.id
  } catch {
    return false
  }
}

// ---------- Invitations ----------

// Random, URL-safe token for invitation links. Only its hash is stored.
export const generateToken = () => crypto.randomBytes(32).toString('base64url')

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')
