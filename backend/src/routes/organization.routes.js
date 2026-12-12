import { Router } from 'express'
import * as org from '../controllers/organization.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { changePlanSchema, updateOrganizationSchema } from '../validations/organization.validation.js'

const router = Router()

router.use(requireAuth)

router.get('/', org.getOrganization)
router.patch('/', requirePermission('org.manage'), validate(updateOrganizationSchema), org.updateOrganization)
router.patch('/plan', requirePermission('billing.manage'), validate(changePlanSchema), org.changePlan)

export default router
