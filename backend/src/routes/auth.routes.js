import { Router } from 'express'
import * as auth from '../controllers/auth.controller.js'
import { requireAuth } from '../middleware/auth.js'
import { authLimiter, loginLimiters, passwordChangeLimiter, resetEmailLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from '../validations/auth.validation.js'

const router = Router()

router.post('/register', authLimiter, validate(registerSchema), auth.register)
router.post('/login', validate(loginSchema), loginLimiters, auth.login)
router.post('/logout', auth.logout)
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), resetEmailLimiter, auth.forgotPassword)
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), auth.resetPassword)
router.post('/change-password', requireAuth, validate(changePasswordSchema), passwordChangeLimiter, auth.changePassword)
router.get('/me', requireAuth, auth.me)

export default router
