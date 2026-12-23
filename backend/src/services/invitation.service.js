import prisma from '../libs/prisma.js'
import env from '../config/env.js'
import ApiError from '../utils/ApiError.js'
import { generateToken, hashToken } from '../utils/tokens.js'
import { serializeInvitation } from '../utils/serializers.js'
import { sendMail } from '../mail/mailer.js'
import { invitationEmail } from '../mail/templates/invitation.js'
import { assertSeatsAvailable } from './plan.service.js'
import { assertCanGrant, findOrgRole } from './role.service.js'
import { hashPassword } from './auth.service.js'
import { postAppUpdate } from './connectApp.js'
import { logActivity } from './activity.service.js'
import { TTL, invalidateOrgLists, keys, remember } from './cache.service.js'

const listInclude = { role: true, invitedBy: { select: { id: true, name: true } } }

const newTokenFields = () => {
  const token = generateToken()
  return {
    token,
    data: {
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + env.INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
      status: 'pending',
    },
  }
}

const inviteUrlFor = (token) => `${env.CLIENT_URL.replace(/\/$/, '')}/invite/${token}`

// Emails the link. If SMTP isn't set up (or sending fails) the inviter gets the link back
// so they can share it themselves.
const deliver = async (invitation, token, { orgName, inviterName }) => {
  const inviteUrl = inviteUrlFor(token)
  const emailSent = await sendMail({
    to: invitation.email,
    ...invitationEmail({
      organizationName: orgName,
      inviterName,
      roleName: invitation.role.name,
      inviteUrl,
      expiresAt: invitation.expiresAt,
    }),
  })
  return { invitation: serializeInvitation(invitation), emailSent, ...(emailSent ? {} : { inviteUrl }) }
}

const assertInvitableRole = (role, actorPerms) => {
  if (role.isSystem) throw new ApiError(400, 'The Owner role cannot be given by invitation')
  assertCanGrant(actorPerms, role.permissions)
}

// Rows are cached unserialized so "expired" is worked out at read time, not cache time.
export const listInvitations = async (organizationId) => {
  const invitations = await remember(keys.invitations(organizationId), TTL.LIST, () =>
    prisma.invitation.findMany({
      where: { organizationId, status: { in: ['pending', 'expired'] } },
      omit: { tokenHash: true },
      include: listInclude,
      orderBy: { createdAt: 'desc' },
    })
  )
  return invitations.map(serializeInvitation)
}

export const createInvitation = async ({ orgId, org, user, permissions }, { email, roleId }) => {
  const role = await findOrgRole(orgId, roleId)
  assertInvitableRole(role, permissions)

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { organizationId: true } })
  if (existingUser) {
    throw new ApiError(
      409,
      existingUser.organizationId === orgId
        ? 'This person is already a member of your organization'
        : 'This email already has an account with another organization'
    )
  }

  // Expire stale invites for this email, then refuse if a live one exists.
  await prisma.invitation.updateMany({
    where: { organizationId: orgId, email, status: 'pending', expiresAt: { lte: new Date() } },
    data: { status: 'expired' },
  })
  const live = await prisma.invitation.findFirst({ where: { organizationId: orgId, email, status: 'pending' } })
  if (live) throw new ApiError(409, 'This email already has a pending invitation. Resend it instead.')

  await assertSeatsAvailable(orgId, org.plan)

  const { token, data } = newTokenFields()
  const invitation = await prisma.invitation.create({
    data: { ...data, organizationId: orgId, email, roleId: role.id, invitedById: user.id },
    include: listInclude,
  })
  await invalidateOrgLists(orgId)
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'invited', target: email })
  return deliver(invitation, token, { orgName: org.name, inviterName: user.name })
}

// Issues a fresh link (the old one stops working) and extends the expiry.
export const resendInvitation = async ({ orgId, org, user, permissions }, invitationId) => {
  const existing = await prisma.invitation.findFirst({
    where: { id: invitationId, organizationId: orgId },
    include: { role: true },
  })
  if (!existing) throw new ApiError(404, 'Invitation not found')
  if (!['pending', 'expired'].includes(existing.status)) {
    throw new ApiError(400, `This invitation was already ${existing.status}`)
  }
  assertInvitableRole(existing.role, permissions)

  const wasCountingASeat = existing.status === 'pending' && existing.expiresAt > new Date()
  if (!wasCountingASeat) await assertSeatsAvailable(orgId, org.plan)

  const { token, data } = newTokenFields()
  const invitation = await prisma.invitation.update({
    where: { id: existing.id },
    data: { ...data, invitedById: user.id },
    include: listInclude,
  })
  await invalidateOrgLists(orgId)
  return deliver(invitation, token, { orgName: org.name, inviterName: user.name })
}

export const revokeInvitation = async ({ orgId, user }, invitationId) => {
  const invitation = await prisma.invitation.findFirst({ where: { id: invitationId, organizationId: orgId } })
  if (!invitation) throw new ApiError(404, 'Invitation not found')
  if (!['pending', 'expired'].includes(invitation.status)) {
    throw new ApiError(400, `This invitation was already ${invitation.status}`)
  }
  await prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'revoked' } })
  await invalidateOrgLists(orgId)
  await logActivity({ organizationId: orgId, actorId: user.id, action: 'revoked the invitation for', target: invitation.email })
}

// ---------- Public (invitee) side ----------

const findUsableInvitation = async (token, db = prisma) => {
  const invitation = await db.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { organization: { include: { plan: true } }, role: true, invitedBy: { select: { name: true } } },
  })
  if (!invitation || invitation.status === 'revoked') {
    throw new ApiError(404, 'This invitation link is invalid or has been revoked')
  }
  if (invitation.status === 'accepted') throw new ApiError(410, 'This invitation has already been accepted. Log in instead.')
  if (invitation.status === 'expired' || invitation.expiresAt <= new Date()) {
    throw new ApiError(410, 'This invitation has expired. Ask your admin to send a new one.')
  }
  return invitation
}

export const getInvitationByToken = async (token) => {
  const inv = await findUsableInvitation(token)
  return {
    email: inv.email,
    expiresAt: inv.expiresAt,
    organization: { name: inv.organization.name },
    role: { name: inv.role.name },
    invitedBy: inv.invitedBy ? { name: inv.invitedBy.name } : null,
  }
}

// Creates the invitee's account inside the inviting organization. Returns the new user id.
export const acceptInvitation = async (token, { name, password }) => {
  const passwordHash = await hashPassword(password)

  const user = await prisma.$transaction(async (tx) => {
    const inv = await findUsableInvitation(token, tx)

    if (await tx.user.findUnique({ where: { email: inv.email }, select: { id: true } })) {
      throw new ApiError(409, 'An account with this email already exists. Log in instead.')
    }
    // The invite already held a seat; just make sure the plan wasn't downgraded since.
    const plan = inv.organization.plan
    if (plan.maxMembers != null) {
      const members = await tx.user.count({ where: { organizationId: inv.organizationId, isActive: true } })
      if (members >= plan.maxMembers) {
        throw new ApiError(403, 'This organization has reached its member limit. Ask your admin to upgrade the plan.')
      }
    }

    const created = await tx.user.create({
      data: {
        organizationId: inv.organizationId,
        roleId: inv.roleId,
        name,
        email: inv.email,
        password: passwordHash,
        lastLoginAt: new Date(),
      },
    })
    // Only succeeds if still pending, so a double submit can't create two accounts.
    const { count } = await tx.invitation.updateMany({
      where: { id: inv.id, status: 'pending' },
      data: { status: 'accepted', acceptedAt: new Date() },
    })
    if (count !== 1) throw new ApiError(409, 'This invitation has already been used')
    return created
  })

  await invalidateOrgLists(user.organizationId)
  await logActivity({ organizationId: user.organizationId, actorId: user.id, action: 'joined the organization', target: user.email })
  postAppUpdate(user.organizationId, 'member_joined', { title: 'New teammate', text: `${user.name} just joined the team. Say hello 👋`, href: '/dashboard/team' })
  return user.id
}
