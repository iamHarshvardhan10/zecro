import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { serializeRole } from '../utils/serializers.js'
import { effectivePermissions } from './auth.service.js'
import { logActivity } from './activity.service.js'
import { TTL, invalidateAuthUsers, invalidateOrgLists, keys, remember } from './cache.service.js'

// A user may only grant permissions they hold themselves (prevents privilege escalation).
export const assertCanGrant = (actorPermissions, permissions) => {
  const missing = permissions.filter((p) => !actorPermissions.has(p))
  if (missing.length) {
    throw new ApiError(403, 'You can only grant permissions that you have yourself', { missing })
  }
}

export const findOrgRole = async (organizationId, roleId, db = prisma) => {
  const role = await db.role.findFirst({ where: { id: roleId, organizationId } })
  if (!role) throw new ApiError(404, 'Role not found')
  return role
}

export const listRoles = (organizationId) =>
  remember(keys.roles(organizationId), TTL.LIST, async () => {
    const roles = await prisma.role.findMany({
      where: { organizationId },
      include: { _count: { select: { users: true } } },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    })
    return roles.map((r) =>
      serializeRole({ ...r, permissions: effectivePermissions(r) }, { memberCount: r._count.users })
    )
  })

const assertNameFree = async (organizationId, name, exceptId) => {
  const clash = await prisma.role.findFirst({
    where: { organizationId, name: { equals: name, mode: 'insensitive' }, NOT: exceptId ? { id: exceptId } : undefined },
    select: { id: true },
  })
  if (clash) throw new ApiError(409, `A role named "${name}" already exists`)
}

export const createRole = async ({ orgId, user, permissions: actorPerms }, data) => {
  assertCanGrant(actorPerms, data.permissions)
  await assertNameFree(orgId, data.name)
  const role = await prisma.role.create({ data: { ...data, organizationId: orgId } })
  await invalidateOrgLists(orgId)
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'created the role', target: role.name })
  return serializeRole(role, { memberCount: 0 })
}

export const updateRole = async ({ orgId, user, permissions: actorPerms }, roleId, data) => {
  const role = await findOrgRole(orgId, roleId)
  if (role.isSystem) throw new ApiError(400, 'The Owner role cannot be changed')
  if (role.id === user.roleId) throw new ApiError(400, 'You cannot edit your own role')
  // Need to hold everything the role has now and will have after the change.
  assertCanGrant(actorPerms, [...role.permissions, ...(data.permissions ?? [])])
  if (data.name) await assertNameFree(orgId, data.name, role.id)

  const updated = await prisma.role.update({
    where: { id: role.id },
    data,
    include: { _count: { select: { users: true } } },
  })
  // Everyone holding this role gets the new permissions on their next request.
  const holders = await prisma.user.findMany({ where: { roleId: role.id }, select: { id: true } })
  await Promise.all([invalidateAuthUsers(holders.map((u) => u.id)), invalidateOrgLists(orgId)])
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'updated the role', target: updated.name })
  return serializeRole(updated, { memberCount: updated._count.users })
}

export const deleteRole = async ({ orgId, user, permissions: actorPerms }, roleId) => {
  const role = await findOrgRole(orgId, roleId)
  if (role.isSystem) throw new ApiError(400, 'The Owner role cannot be deleted')
  assertCanGrant(actorPerms, role.permissions)
  const memberCount = await prisma.user.count({ where: { roleId: role.id } })
  if (memberCount > 0) {
    throw new ApiError(409, `This role is assigned to ${memberCount} member(s). Move them to another role first.`)
  }
  // Pending invitations for this role are removed with it (onDelete: Cascade).
  await prisma.role.delete({ where: { id: role.id } })
  await invalidateOrgLists(orgId)
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'deleted the role', target: role.name })
}
