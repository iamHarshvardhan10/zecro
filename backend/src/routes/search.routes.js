import { Router } from 'express'
import * as search from '../controllers/search.controller.js'
import { requireAuth } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { searchQuery } from '../validations/search.validation.js'

const router = Router()

// Open to every member; each kind of result needs its module's permission (search.service.js).
router.get('/', requireAuth, validate(searchQuery, 'query'), search.search)

export default router
