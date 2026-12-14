import bcrypt from 'bcrypt'
import prisma from '../libs/prisma.js'
import { ALL_PERMISSIONS, DEFAULT_ROLES } from '../config/permissions.js'
import ApiError from '../utils/ApiError.js'
import { uniqueSlug } from '../utils/slugify.js'
import { serializeMember, serializeOrganization } from '../utils/serializers.js'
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
// instead of one per member. The password hash is never read here, so it never reaches Redis.
export const loadAuthUser = async (userId) => {
  const cachedUser = await getCached(keys.authUser(userId))
  if (cachedUser) {
    const cachedOrg = await getCached(keys.org(cachedUser.organizationId))
    if (cachedOrg) return { ...cachedUser, organization: cachedOrg }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { password: true },
    include: sessionInclude,
  })
  if (!user) return null

  const { organization, ...userAndRole } = user
  await Promise.all([
    setCached(keys.authUser(userId), userAndRole, TTL.AUTH),
    setCached(keys.org(organization.id), organization, TTL.AUTH),
  ])
  return user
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
