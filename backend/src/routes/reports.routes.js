import { Router } from 'express'
import * as reports from '../controllers/reports.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { downloadParam, monthsQuery, sectionParam } from '../validations/reports.validation.js'

// Reports. reports.view opens the page; each section also needs its own module's permission
// (checked in reports.service.js).
const router = Router()

router.use(requireAuth, requirePermission('reports.view'))

router.get('/', reports.options)
router.get('/download/:key', validate(downloadParam, 'params'), validate(monthsQuery, 'query'), reports.download)
router.get('/:section', validate(sectionParam, 'params'), validate(monthsQuery, 'query'), reports.section)

export default router
