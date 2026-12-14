import { Router } from 'express'
import * as team from '../controllers/team.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { myProfileSchema, teamMemberSchema } from '../validations/team.validation.js'

const router = Router()

// Every member can see the team and edit their own profile.
router.use(requireAuth)

router.get('/', team.listTeam)
router.get('/me', team.getMyProfile)
router.put('/me', validate(myProfileSchema), team.updateMyProfile)
router.get('/:id', validate(idParam, 'params'), team.getMember)
router.patch('/:id', requirePermission('members.manage'), validate(idParam, 'params'), validate(teamMemberSchema), team.updateMember)

export default router
