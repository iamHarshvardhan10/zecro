import prisma from '../libs/prisma.js'
import * as authService from '../services/auth.service.js'
import { signAuthToken } from '../utils/tokens.js'
import { setAuthCookie, clearAuthCookie } from '../utils/cookies.js'

const startSession = (res, user, status = 200) => {
  setAuthCookie(res, signAuthToken(user.id))
  res.status(status).json(authService.buildSession(user))
}

export const register = async (req, res) => {
  const user = await authService.registerOrganization(req.body)
  startSession(res, user, 201)
}

export const login = async (req, res) => {
  const user = await authService.login(req.body)
  startSession(res, user)
}

export const logout = (req, res) => {
  clearAuthCookie(res)
  res.json({ message: 'Logged out' })
}

export const me = (req, res) => {
  res.json(authService.buildSession(req.user))
}

// Used after accepting an invitation.
export const startSessionFor = async (res, userId, status = 200) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true, organization: { include: { plan: true } } },
  })
  startSession(res, user, status)
}
