import env from '../config/env.js'

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const baseOptions = {
  httpOnly: true, // not readable from JS
  secure: env.isProduction, // HTTPS only in production
  sameSite: 'lax',
  path: '/',
}

export const setAuthCookie = (res, token) =>
  res.cookie(env.COOKIE_NAME, token, { ...baseOptions, maxAge: MAX_AGE_MS })

export const clearAuthCookie = (res) => res.clearCookie(env.COOKIE_NAME, baseOptions)
