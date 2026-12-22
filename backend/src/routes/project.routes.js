import { Router } from 'express'
import * as projects from '../controllers/project.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { projectSchema } from '../validations/project.validation.js'

const router = Router()

// projects.view sees every project; projects.manage adds, edits and deletes them.
router.use(requireAuth, requirePermission('projects.view'))

router.get('/', projects.list)
router.get('/members', requirePermission('projects.manage'), projects.members)
router.get('/clients', requirePermission('projects.manage'), projects.clients)
router.post('/', requirePermission('projects.manage'), validate(projectSchema), projects.create)
router.put('/:id', requirePermission('projects.manage'), validate(idParam, 'params'), validate(projectSchema), projects.update)
router.delete('/:id', requirePermission('projects.manage'), validate(idParam, 'params'), projects.remove)

export default router
