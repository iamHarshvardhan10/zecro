import * as invitationService from '../services/invitation.service.js'
import { startSessionFor } from './auth.controller.js'

export const listInvitations = async (req, res) => {
  res.json({ invitations: await invitationService.listInvitations(req.orgId) })
}

export const createInvitation = async (req, res) => {
  res.status(201).json(await invitationService.createInvitation(req, req.body))
}

export const resendInvitation = async (req, res) => {
  res.json(await invitationService.resendInvitation(req, req.validated.params.id))
}

export const revokeInvitation = async (req, res) => {
  await invitationService.revokeInvitation(req, req.validated.params.id)
  res.status(204).end()
}

// Public: lets the accept page show "X invited you to join Y as Z".
export const getInvitationByToken = async (req, res) => {
  res.json({ invitation: await invitationService.getInvitationByToken(req.validated.params.token) })
}

// Public: creates the account and logs the new member in.
export const acceptInvitation = async (req, res) => {
  const userId = await invitationService.acceptInvitation(req.validated.params.token, req.body)
  await startSessionFor(res, userId, 201)
}
