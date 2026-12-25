import { Router } from 'express'
import * as admin from '../controllers/admin.controller.js'
import { requireAdmin } from '../middleware/adminAuth.js'
import { adminLoginLimiters } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { adminLoginSchema, organizationsQuery } from '../validations/admin.validation.js'
import { idParam } from '../validations/common.validation.js'

// The platform admin panel: /api/admin. Read-only apart from signing in and out.

const router = Router()

router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})
router.post('/login', validate(adminLoginSchema), adminLoginLimiters, admin.login)
router.post('/logout', admin.logout)

router.use(requireAdmin)
router.get('/me', admin.me)
router.get('/overview', admin.overview)
router.get('/organizations', validate(organizationsQuery, 'query'), admin.listOrganizations)
router.get('/organizations/:id', validate(idParam, 'params'), admin.getOrganization)
router.get('/health', admin.health)
router.get('/log', admin.log)

export default router
