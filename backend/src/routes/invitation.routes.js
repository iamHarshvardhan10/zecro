import { Router } from 'express'
import * as inv from '../controllers/invitation.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { authLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { acceptInvitationSchema, createInvitationSchema, tokenParam } from '../validations/invitation.validation.js'

const router = Router()

// Public — used by the invite-accept page (no login yet).
router.get('/token/:token', authLimiter, validate(tokenParam, 'params'), inv.getInvitationByToken)
router.post('/token/:token/accept', authLimiter, validate(tokenParam, 'params'), validate(acceptInvitationSchema), inv.acceptInvitation)

// Organization side.
router.get('/', requireAuth, requirePermission('members.view'), inv.listInvitations)
router.post('/', requireAuth, requirePermission('members.invite'), validate(createInvitationSchema), inv.createInvitation)
router.post('/:id/resend', requireAuth, requirePermission('members.invite'), validate(idParam, 'params'), inv.resendInvitation)
router.delete('/:id', requireAuth, requirePermission('members.invite'), validate(idParam, 'params'), inv.revokeInvitation)

export default router
