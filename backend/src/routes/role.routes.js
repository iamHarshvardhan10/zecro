import { Router } from 'express'
import * as roles from '../controllers/role.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { createRoleSchema, updateRoleSchema } from '../validations/role.validation.js'

const router = Router()

router.use(requireAuth)

router.get('/permissions', roles.getPermissionCatalog)
router.get('/', requirePermission('members.view'), roles.listRoles)
router.post('/', requirePermission('roles.manage'), validate(createRoleSchema), roles.createRole)
router.patch('/:id', requirePermission('roles.manage'), validate(idParam, 'params'), validate(updateRoleSchema), roles.updateRole)
router.delete('/:id', requirePermission('roles.manage'), validate(idParam, 'params'), roles.deleteRole)

export default router
