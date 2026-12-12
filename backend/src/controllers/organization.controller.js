import * as orgService from '../services/organization.service.js'

export const getOrganization = async (req, res) => {
  res.json({ organization: await orgService.getOrganization(req.org) })
}

export const updateOrganization = async (req, res) => {
  res.json({ organization: await orgService.updateOrganization(req, req.body) })
}

export const changePlan = async (req, res) => {
  res.json({ organization: await orgService.changePlan(req, req.body.planCode) })
}
