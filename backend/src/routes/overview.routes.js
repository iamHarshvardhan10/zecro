import { Router } from 'express'
import * as overview from '../controllers/overview.controller.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// Every member has an overview; what it contains depends on their permissions (overview.service.js).
router.get('/', requireAuth, overview.overview)
router.get('/badges', requireAuth, overview.badges)

export default router
