import { Router } from 'express'
import * as members from '../controllers/member.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { updateMemberSchema } from '../validations/member.validation.js'

const router = Router()

router.use(requireAuth)

router.get('/', requirePermission('members.view'), members.listMembers)
router.patch('/:id', requirePermission('members.manage'), validate(idParam, 'params'), validate(updateMemberSchema), members.updateMember)
router.delete('/:id', requirePermission('members.manage'), validate(idParam, 'params'), members.removeMember)

export default router
