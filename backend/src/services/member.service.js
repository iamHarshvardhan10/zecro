import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { serializeMember } from '../utils/serializers.js'
import { assertCanGrant, findOrgRole } from './role.service.js'
import { assertSeatsAvailable } from './plan.service.js'
import { logActivity } from './activity.service.js'
import { TTL, invalidateAuthUsers, invalidateOrgLists, keys, remember } from './cache.service.js'

export const listMembers = (organizationId) =>
  remember(keys.members(organizationId), TTL.LIST, async () => {
    const users = await prisma.user.findMany({
      where: { organizationId },
      include: { role: true },
      orderBy: { createdAt: 'asc' },
    })
    return users.map(serializeMember)
  })

// A role change, deactivation or removal must reach requireAuth on the member's next request.
const invalidateMember = (orgId, memberId) =>
  Promise.all([invalidateAuthUsers([memberId]), invalidateOrgLists(orgId)])

const findMember = async (organizationId, id) => {
  const member = await prisma.user.findFirst({ where: { id, organizationId }, include: { role: true } })
  if (!member) throw new ApiError(404, 'Member not found')
  return member
}

// Guards shared by update/remove.
const assertCanActOn = (actor, actorPerms, member) => {
  if (member.id === actor.id) throw new ApiError(400, 'You cannot change your own membership')
  if (member.role.isSystem) throw new ApiError(400, 'The organization owner cannot be changed or removed')
  // Can't manage someone who has more access than you.
  assertCanGrant(actorPerms, member.role.permissions)
}

export const updateMember = async ({ orgId, org, user: actor, permissions }, memberId, { roleId, isActive }) => {
  const member = await findMember(orgId, memberId)
  assertCanActOn(actor, permissions, member)

  const data = {}
  if (roleId !== undefined && roleId !== member.roleId) {
    const role = await findOrgRole(orgId, roleId)
    if (role.isSystem) throw new ApiError(400, 'The Owner role cannot be assigned')
    assertCanGrant(permissions, role.permissions)
    data.roleId = role.id
  }
  if (isActive !== undefined && isActive !== member.isActive) {
    if (isActive) await assertSeatsAvailable(orgId, org.plan) // reactivating takes a seat
    data.isActive = isActive
  }
  if (!Object.keys(data).length) return serializeMember(member)

  const updated = await prisma.user.update({ where: { id: member.id }, data, include: { role: true } })
  await invalidateMember(orgId, member.id)
  const action =
    data.roleId ? `changed the role of ${member.email} to` : isActive ? 'reactivated' : 'deactivated'
  await logActivity({ organizationId: orgId, actorId: actor.id, action, target: data.roleId ? updated.role.name : member.email })
  return serializeMember(updated)
}

export const removeMember = async ({ orgId, user: actor, permissions }, memberId) => {
  const member = await findMember(orgId, memberId)
  assertCanActOn(actor, permissions, member)
  // Their records stay; owner/assignee links are set to null (onDelete: SetNull).
  await prisma.user.delete({ where: { id: member.id } })
  await invalidateMember(orgId, member.id)
  await logActivity({ organizationId: orgId, actorId: actor.id, action: 'removed', target: member.email })
}
