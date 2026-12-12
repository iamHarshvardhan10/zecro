import * as memberService from '../services/member.service.js'

export const listMembers = async (req, res) => {
  res.json({ members: await memberService.listMembers(req.orgId) })
}

export const updateMember = async (req, res) => {
  res.json({ member: await memberService.updateMember(req, req.validated.params.id, req.body) })
}

export const removeMember = async (req, res) => {
  await memberService.removeMember(req, req.validated.params.id)
  res.status(204).end()
}
