import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { serializeOrganization } from '../utils/serializers.js'
import { findActivePlan, getCachedSeatUsage, getSeatUsage, subscriptionFieldsFor } from './plan.service.js'
import { logActivity } from './activity.service.js'
import { invalidateOrg } from './cache.service.js'

export const getOrganization = async (org) => {
  const usage = await getCachedSeatUsage(org.id)
  return { ...serializeOrganization(org), usage: { ...usage, maxMembers: org.plan.maxMembers } }
}

export const updateOrganization = async ({ orgId, user }, data) => {
  const org = await prisma.organization.update({ where: { id: orgId }, data, include: { plan: true } })
  await invalidateOrg(orgId)
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'updated organization details', target: org.name })
  return getOrganization(org)
}

// No payment provider yet: switching is immediate. Downgrades are blocked if the
// organization has more members/pending invites than the new plan allows.
export const changePlan = async ({ orgId, org, user }, planCode) => {
  const plan = await findActivePlan(planCode)
  if (plan.id === org.planId) throw new ApiError(400, `You are already on the ${plan.name} plan`)

  if (plan.maxMembers != null) {
    const { used } = await getSeatUsage(orgId)
    if (used > plan.maxMembers) {
      throw new ApiError(
        409,
        `The ${plan.name} plan allows ${plan.maxMembers} members, but you have ${used} (including pending invitations). Remove members or revoke invitations first.`
      )
    }
  }

  const updated = await prisma.organization.update({
    where: { id: orgId },
    data: { planId: plan.id, ...subscriptionFieldsFor(plan) },
    include: { plan: true },
  })
  await invalidateOrg(orgId) // plan limits are read from the cached organization
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'changed the plan to', target: plan.name })
  return getOrganization(updated)
}
