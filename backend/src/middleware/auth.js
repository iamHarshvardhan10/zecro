import prisma from '../libs/prisma.js'
import env from '../config/env.js'
import { ALL_PERMISSIONS } from '../config/permissions.js'
import { verifyAuthToken } from '../utils/tokens.js'
import ApiError from '../utils/ApiError.js'

const readToken = (req) => {
  const cookieToken = req.cookies?.[env.COOKIE_NAME]
  if (cookieToken) return cookieToken
  const header = req.headers.authorization
  return header?.startsWith('Bearer ') ? header.slice(7) : null
}

// Loads the user fresh on every request, so role/permission changes and
// deactivation take effect immediately. Sets req.user, req.org, req.permissions.
export const requireAuth = async (req, res, next) => {
  const userId = verifyAuthToken(readToken(req))
  if (!userId) throw new ApiError(401, 'Not authenticated')

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true, organization: { include: { plan: true } } },
  })
  if (!user || !user.isActive) throw new ApiError(401, 'Not authenticated')

  req.user = user
  req.org = user.organization
  req.orgId = user.organizationId
  // The Owner role always has every permission, even ones added later.
  req.permissions = new Set(user.role.isSystem ? ALL_PERMISSIONS : user.role.permissions)
  next()
}

// Use after requireAuth. Requires ALL the listed permissions.
export const requirePermission =
  (...keys) =>
  (req, res, next) => {
    const missing = keys.filter((k) => !req.permissions?.has(k))
    if (missing.length) throw new ApiError(403, 'You do not have permission to do this')
    next()
  }
