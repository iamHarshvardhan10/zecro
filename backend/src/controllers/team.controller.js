import * as teamService from '../services/team.service.js'

export const listTeam = async (req, res) => {
  res.json({ members: await teamService.listTeam(req.orgId) })
}

export const getMyProfile = async (req, res) => {
  res.json({ member: await teamService.getMember(req, req.user.id) })
}

export const updateMyProfile = async (req, res) => {
  res.json({ member: await teamService.updateMyProfile(req, req.body) })
}

export const getMember = async (req, res) => {
  res.json({ member: await teamService.getMember(req, req.validated.params.id) })
}

export const updateMember = async (req, res) => {
  res.json({ member: await teamService.updateTeamMember(req, req.validated.params.id, req.body) })
}
