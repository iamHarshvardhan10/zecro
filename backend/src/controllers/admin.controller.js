import * as admin from '../services/admin.service.js'
import { clearAdminCookie, setAdminCookie } from '../utils/cookies.js'
import { getClientIp } from '../utils/ip.js'

export const login = async (req, res) => {
  const session = await admin.login(req.body, getClientIp(req))
  setAdminCookie(res, session.token, admin.ADMIN_SESSION_HOURS)
  res.json({ admin: admin.adminOut(session.admin) })
}

export const logout = (req, res) => {
  clearAdminCookie(res)
  res.status(204).end()
}

export const me = (req, res) => res.json({ admin: admin.adminOut(req.admin) })
export const overview = async (req, res) => res.json(await admin.overview())
export const listOrganizations = async (req, res) => res.json(await admin.listOrganizations(req.validated.query))
export const getOrganization = async (req, res) => res.json(await admin.getOrganization(req.admin, req.validated.params.id, getClientIp(req)))
export const health = async (req, res) => res.json(await admin.health())
export const log = async (req, res) => res.json({ entries: await admin.listLog() })
