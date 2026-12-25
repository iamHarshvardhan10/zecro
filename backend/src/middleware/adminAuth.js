import { authenticateAdmin } from '../services/admin.service.js'
import ApiError from '../utils/ApiError.js'
import { ADMIN_COOKIE } from '../utils/cookies.js'

/** Platform admins only. Sets req.admin. Members' sessions (requireAuth) are never accepted here. */
export const requireAdmin = async (req, res, next) => {
  const admin = await authenticateAdmin(req.cookies?.[ADMIN_COOKIE])
  if (!admin) throw new ApiError(401, 'Not signed in')
  req.admin = admin
  next()
}
