import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import * as payroll from '../controllers/payroll.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentRenderLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  generateSchema,
  monthQuery,
  salarySchema,
  sendSchema,
  settingsSchema,
  userIdParam,
} from '../validations/payroll.validation.js'

const router = Router()

// Sending renders a PDF and a Word file per slip; a whole payroll run goes out one slip at a time.
const sendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 500,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many salary slips sent in the last hour, please try again later' },
})

const id = validate(idParam, 'params')
const view = requirePermission('payroll.view')
const manage = requirePermission('payroll.view', 'payroll.manage')

router.use(requireAuth)

// Every member: their own sent slips (the service checks access to each file).
router.get('/mine', payroll.mine)
router.get('/payslips/:id/pdf', id, documentRenderLimiter, payroll.download('pdf'))
router.get('/payslips/:id/docx', id, documentRenderLimiter, payroll.download('docx'))

router.get('/settings', view, payroll.getSettings)
router.put('/settings', manage, validate(settingsSchema), payroll.updateSettings)
router.get('/salaries', view, payroll.listSalaries)
router.put('/salaries/:userId', manage, validate(userIdParam, 'params'), validate(salarySchema), payroll.setSalary)
router.get('/run', view, validate(monthQuery, 'query'), payroll.run)
router.post('/payslips', manage, validate(generateSchema), payroll.generate)
router.post('/payslips/:id/send', manage, id, sendLimiter, validate(sendSchema), payroll.send)
router.delete('/payslips/:id', manage, id, payroll.remove)

export default router
