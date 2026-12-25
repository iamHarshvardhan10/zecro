import { Router } from 'express'
import * as proposals from '../controllers/proposal.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentSendLimiter, publicLinkLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  acceptSchema,
  createSchema,
  declineSchema,
  outcomeSchema,
  sectionSchema,
  sectionUpdateSchema,
  sendSchema,
  settingsSchema,
  tokenParam,
  updateSchema,
} from '../validations/proposal.validation.js'

// ---------- Signed-in team: /api/proposals ----------

export const proposalRoutes = Router()
const id = validate(idParam, 'params')
const manage = requirePermission('proposals.view', 'proposals.manage')

proposalRoutes.use(requireAuth, requirePermission('proposals.view'))
proposalRoutes.get('/', proposals.list)
proposalRoutes.get('/options', proposals.options)
proposalRoutes.get('/settings', proposals.getSettings)
proposalRoutes.put('/settings', manage, validate(settingsSchema), proposals.updateSettings)
proposalRoutes.get('/sections', proposals.listSections)
proposalRoutes.post('/sections', manage, validate(sectionSchema), proposals.createSection)
proposalRoutes.patch('/sections/:id', manage, id, validate(sectionUpdateSchema), proposals.updateSection)
proposalRoutes.delete('/sections/:id', manage, id, proposals.removeSection)
proposalRoutes.post('/', manage, validate(createSchema), proposals.create)
proposalRoutes.get('/:id', id, proposals.get)
proposalRoutes.patch('/:id', manage, id, validate(updateSchema), proposals.update)
proposalRoutes.delete('/:id', manage, id, proposals.remove)
proposalRoutes.post('/:id/revise', manage, id, proposals.revise)
proposalRoutes.post('/:id/send', manage, id, documentSendLimiter, validate(sendSchema), proposals.send)
proposalRoutes.post('/:id/mark-sent', manage, id, proposals.markSent)
proposalRoutes.post('/:id/outcome', manage, id, validate(outcomeSchema), proposals.outcome)

// ---------- The client's link: /api/public/proposals/:token (no sign-in) ----------

export const publicProposalRoutes = Router()
const token = validate(tokenParam, 'params')

publicProposalRoutes.get('/:token', token, publicLinkLimiter(120, 10), proposals.publicView)
publicProposalRoutes.get('/:token/pdf', token, publicLinkLimiter(20, 10, 'Too many downloads, please try again in a few minutes'), proposals.publicPdf)
publicProposalRoutes.post('/:token/accept', token, publicLinkLimiter(10, 10, 'Too many attempts, please try again shortly'), validate(acceptSchema), proposals.publicAccept)
publicProposalRoutes.post('/:token/decline', token, publicLinkLimiter(10, 10, 'Too many attempts, please try again shortly'), validate(declineSchema), proposals.publicDecline)
