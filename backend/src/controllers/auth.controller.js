import prisma from '../libs/prisma.js'
import * as authService from '../services/auth.service.js'
import { signAuthToken } from '../utils/tokens.js'
import { setAuthCookie, clearAuthCookie } from '../utils/cookies.js'

const startSession = (res, user, status = 200) => {
  setAuthCookie(res, signAuthToken(user))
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

export const forgotPassword = async (req, res) => {
  await authService.requestPasswordReset(req.body)
  res.json({ message: 'If that email has an account, a reset link is on its way.' })
}

export const resetPassword = async (req, res) => {
  await authService.resetPassword(req.body)
  clearAuthCookie(res)
  res.json({ message: 'Your password was changed. Log in with the new one.' })
}

// Every session ends with the old password, so this device gets a new one.
export const changePassword = async (req, res) => {
  startSession(res, await authService.changePassword(req.user.id, req.body))
}

// Used after accepting an invitation.
export const startSessionFor = async (res, userId, status = 200) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true, organization: { include: { plan: true } } },
  })
  startSession(res, user, status)
}
