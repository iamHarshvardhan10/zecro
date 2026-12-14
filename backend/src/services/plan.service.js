import prisma from '../libs/prisma.js'
import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'
import { TTL, keys, remember } from './cache.service.js'

// Plans only change through the seed script; run `npm run cache:clear` after re-seeding
// (or wait an hour) for the signup page to show the change.
export const listPlans = () =>
  remember(keys.plans(), TTL.PLANS, () =>
    prisma.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } })
  )

export const findActivePlan = async (code, db = prisma) => {
  const plan = await db.plan.findUnique({ where: { code } })
  if (!plan || !plan.isActive) throw new ApiError(400, 'Selected plan is not available')
  return plan
}

// Payments aren't wired up yet: paid plans start as a trial, the free plan is simply active.
export const subscriptionFieldsFor = (plan) =>
  Number(plan.priceMonthly) > 0
    ? {
        subscriptionStatus: 'trialing',
        currentPeriodEnd: new Date(Date.now() + env.PAID_PLAN_TRIAL_DAYS * 24 * 60 * 60 * 1000),
      }
    : { subscriptionStatus: 'active', currentPeriodEnd: null }

// Seats in use = active members + pending (unexpired) invitations.
export const getSeatUsage = async (organizationId, db = prisma) => {
  const [members, pendingInvites] = await Promise.all([
    db.user.count({ where: { organizationId, isActive: true } }),
    db.invitation.count({ where: { organizationId, status: 'pending', expiresAt: { gt: new Date() } } }),
  ])
  return { members, pendingInvites, used: members + pendingInvites }
}

// For display only (organization page). Limit checks use getSeatUsage so they always
// count against the database.
export const getCachedSeatUsage = (organizationId) =>
  remember(keys.seatUsage(organizationId), TTL.LIST, () => getSeatUsage(organizationId))

// Throws if adding `extra` seats would exceed the plan's member limit.
export const assertSeatsAvailable = async (organizationId, plan, { extra = 1, db = prisma } = {}) => {
  if (plan.maxMembers == null) return
  const { used } = await getSeatUsage(organizationId, db)
  if (used + extra > plan.maxMembers) {
    throw new ApiError(
      403,
      `Your ${plan.name} plan allows up to ${plan.maxMembers} members (including pending invitations). Upgrade your plan to add more.`
    )
  }
}
