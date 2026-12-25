import bcrypt from 'bcrypt'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { ALL_PERMISSIONS, DEFAULT_ROLES } from '../config/permissions.js'
import { sendMail } from '../mail/mailer.js'
import { passwordChangedEmail, passwordResetEmail } from '../mail/templates/password.js'
import ApiError from '../utils/ApiError.js'
import { uniqueSlug } from '../utils/slugify.js'
import { serializeMember, serializeOrganization } from '../utils/serializers.js'
import { RESET_EXPIRY_MINUTES, isValidResetToken, passwordStamp, readResetUserId, signResetToken, verifyAuthToken } from '../utils/tokens.js'
import { findActivePlan, subscriptionFieldsFor } from './plan.service.js'
import { logActivity } from './activity.service.js'
import { TTL, getCached, invalidate, keys, setCached } from './cache.service.js'

const SALT_ROUNDS = 12
// Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS)

export const hashPassword = (password) => bcrypt.hash(password, SALT_ROUNDS)

export const effectivePermissions = (role) => (role.isSystem ? ALL_PERMISSIONS : role.permissions)

// What the frontend needs after login / on page load.
export const buildSession = (user) => ({
  user: serializeMember(user),
  organization: serializeOrganization(user.organization),
  permissions: effectivePermissions(user.role),
})

const sessionInclude = { role: true, organization: { include: { plan: true } } }

// Loads the signed-in user with role, organization and plan for requireAuth.
// Cached as two entries (user+role, org+plan) so an organization change clears one key
// instead of one per member. The password hash is swapped for its stamp, so it never reaches Redis.
const loadAuthUser = async (userId, { fresh = false } = {}) => {
  const cachedUser = fresh ? null : await getCached(keys.authUser(userId))
  if (cachedUser?.passwordStamp) {
    const cachedOrg = await getCached(keys.org(cachedUser.organizationId))
    if (cachedOrg) return { ...cachedUser, organization: cachedOrg }
  }

  const row = await prisma.user.findUnique({ where: { id: userId }, include: sessionInclude })
  if (!row) return null

  const { organization, password, ...rest } = row
  const userAndRole = { ...rest, passwordStamp: passwordStamp(password) }
  await Promise.all([
    setCached(keys.authUser(userId), userAndRole, TTL.AUTH),
    setCached(keys.org(organization.id), organization, TTL.AUTH),
  ])
  return { ...userAndRole, organization }
}

/** The active member a session token belongs to, or null. Sessions from before a password change don't count. */
export const authenticate = async (token) => {
  const session = verifyAuthToken(token)
  if (!session) return null
  let user = await loadAuthUser(session.userId)
  // The cached entry can be from just before a password change: check the database before refusing.
  if (user && user.passwordStamp !== session.stamp) user = await loadAuthUser(session.userId, { fresh: true })
  return user?.isActive && user.passwordStamp === session.stamp ? user : null
}

export const assertEmailAvailable = async (email, db = prisma) => {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) throw new ApiError(409, 'An account with this email already exists. Try logging in instead.')
}

// Creates the organization, its default roles and the owner account in one transaction.
export const registerOrganization = async ({ organization, user, planCode }) => {
  const plan = await findActivePlan(planCode)
  await assertEmailAvailable(user.email)
  const passwordHash = await hashPassword(user.password)
  const slug = await uniqueSlug(prisma, organization.name)

  const created = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { ...organization, slug, planId: plan.id, ...subscriptionFieldsFor(plan) },
    })

    const roles = await tx.role.createManyAndReturn({
      data: DEFAULT_ROLES.map((r) => ({ ...r, isSystem: Boolean(r.isSystem), organizationId: org.id })),
      select: { id: true, isSystem: true },
    })
    const ownerRole = roles.find((r) => r.isSystem)

    return tx.user.create({
      data: {
        organizationId: org.id,
        roleId: ownerRole.id,
        name: user.name,
        email: user.email,
        password: passwordHash,
        lastLoginAt: new Date(),
      },
      include: sessionInclude,
    })
  })

  await logActivity({ organizationId: created.organizationId, actorId: created.id, action: 'created the organization', target: created.organization.name })
  return created
}

export const login = async ({ email, password }) => {
  const user = await prisma.user.findUnique({ where: { email }, include: sessionInclude })
  const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH)
  if (!user || !ok) throw new ApiError(401, 'Invalid email or password')
  if (!user.isActive) throw new ApiError(403, 'Your account has been deactivated. Contact your organization admin.')

  // Record the login without re-reading the user and its relations (saves a round trip).
  const lastLoginAt = new Date()
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt }, select: { id: true } })
  // lastLoginAt shows in /me and the members list.
  await invalidate(keys.authUser(user.id), keys.members(user.organizationId))
  return { ...user, lastLoginAt }
}

// ---------- Forgotten and changed passwords ----------

const appUrl = (path) => `${env.CLIENT_URL.replace(/\/$/, '')}${path}`

// Saves a new password, only if it's still the one we checked (so a reset link works once even when
// it's submitted twice at the same moment). Returns the user with the new hash, or null.
const replacePassword = async (user, password) => {
  const hash = await hashPassword(password)
  const { count } = await prisma.user.updateMany({ where: { id: user.id, password: user.password }, data: { password: hash } })
  if (!count) return null
  await invalidate(keys.authUser(user.id))
  // Not awaited: the password is already changed, whatever happens to the email.
  sendMail({ to: user.email, ...passwordChangedEmail({ organizationName: user.organization.name, name: user.name, resetUrl: appUrl('/forgot-password') }) })
  return { ...user, password: hash }
}

/** Emails a reset link if the address has an active account. Never tells the caller whether it does. */
export const requestPasswordReset = async ({ email }) => {
  const user = await prisma.user.findUnique({ where: { email }, include: { organization: true } })
  if (!user?.isActive) return
  // Not awaited: the time it takes would give away that the account exists.
  sendMail({
    to: user.email,
    ...passwordResetEmail({
      organizationName: user.organization.name,
      name: user.name,
      resetUrl: appUrl(`/reset-password/${signResetToken(user)}`),
      expiryMinutes: RESET_EXPIRY_MINUTES,
    }),
  })
}

export const resetPassword = async ({ token, password }) => {
  const userId = readResetUserId(token)
  const user = userId && (await prisma.user.findUnique({ where: { id: userId }, include: { organization: true } }))
  const changed = user?.isActive && isValidResetToken(token, user) && (await replacePassword(user, password))
  if (!changed) throw new ApiError(410, 'This reset link has expired or was already used. Ask for a new one.')
}

/** Returns the user with the new password, to start a new session: all the existing ones end. */
export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: sessionInclude })
  if (!(await bcrypt.compare(currentPassword, user.password))) throw new ApiError(400, 'Your current password is not correct')
  if (currentPassword === newPassword) throw new ApiError(400, 'Choose a password different from your current one')
  const changed = await replacePassword(user, newPassword)
  if (!changed) throw new ApiError(409, 'Your password was just changed somewhere else. Log in again.')
  return changed
}
