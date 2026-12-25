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

// The admin panel's own cookie: sent only to /api/admin, and never from another site.
export const ADMIN_COOKIE = 'zecroo_admin'
const adminOptions = { ...baseOptions, sameSite: 'strict', path: '/api/admin' }

export const setAdminCookie = (res, token, hours) =>
  res.cookie(ADMIN_COOKIE, token, { ...adminOptions, maxAge: hours * 60 * 60 * 1000 })

export const clearAdminCookie = (res) => res.clearCookie(ADMIN_COOKIE, adminOptions)

export const clearAuthCookie = (res) => res.clearCookie(env.COOKIE_NAME, baseOptions)
