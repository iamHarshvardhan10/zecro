import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import env from '../config/env.js'

export const signAuthToken = (userId) =>
  jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN })

// Returns the user id, or null if the token is missing/invalid/expired.
export const verifyAuthToken = (token) => {
  try {
    return jwt.verify(token, env.JWT_SECRET).sub ?? null
  } catch {
    return null
  }
}

// Random, URL-safe token for invitation links. Only its hash is stored.
export const generateToken = () => crypto.randomBytes(32).toString('base64url')

export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')
