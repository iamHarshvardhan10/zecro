import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import * as proposals from '../controllers/proposal.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentSendLimiter } from '../middleware/rateLimit.js'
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
const byIp = (limit, windowMinutes, message) =>
  rateLimit({ windowMs: windowMinutes * 60 * 1000, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { message } })
const token = validate(tokenParam, 'params')

publicProposalRoutes.get('/:token', byIp(120, 10, 'Too many requests, please try again shortly'), token, proposals.publicView)
publicProposalRoutes.get('/:token/pdf', byIp(20, 10, 'Too many downloads, please try again in a few minutes'), token, proposals.publicPdf)
publicProposalRoutes.post('/:token/accept', byIp(10, 10, 'Too many attempts, please try again shortly'), token, validate(acceptSchema), proposals.publicAccept)
publicProposalRoutes.post('/:token/decline', byIp(10, 10, 'Too many attempts, please try again shortly'), token, validate(declineSchema), proposals.publicDecline)
