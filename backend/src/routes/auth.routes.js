import { Router } from 'express'
import * as auth from '../controllers/auth.controller.js'
import { requireAuth } from '../middleware/auth.js'
import { authLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { loginSchema, registerSchema } from '../validations/auth.validation.js'

const router = Router()

router.post('/register', authLimiter, validate(registerSchema), auth.register)
router.post('/login', authLimiter, validate(loginSchema), auth.login)
router.post('/logout', auth.logout)
router.get('/me', requireAuth, auth.me)

export default router
