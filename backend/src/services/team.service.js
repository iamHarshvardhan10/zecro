import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { TTL, invalidate, keys, remember } from './cache.service.js'

// Team directory and org chart. Every member can see the team; members fill in their own
// profile (Settings → My profile); admins (members.manage) set designation, department,
// joining date and the reporting line for anyone.

const PRIVATE_VIEW = 'members.manage'

const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const today = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : iso) // keeps null / undefined

// Whole months from a to b (0 if b is earlier).
const monthsBetween = (a, b) => {
  const months =
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0)
  return Math.max(0, months)
}

// Experience is saved as "N months as of date", so it grows by itself.
const totalExperienceMonths = (p) =>
  p?.experienceMonths == null ? null : p.experienceMonths + (p.experienceAsOf ? monthsBetween(p.experienceAsOf, today()) : 0)

const serializePublic = (user) => {
  const p = user.profile
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: { name: user.role.name, isSystem: user.role.isSystem },
    reportsToId: p?.reportsToId ?? null,
    designation: p?.designation ?? null,
    department: p?.department ?? null,
    dateOfJoining: isoDate(p?.dateOfJoining),
    monthsAtCompany: p?.dateOfJoining ? monthsBetween(p.dateOfJoining, today()) : null,
    totalExperienceMonths: totalExperienceMonths(p),
    phone: p?.phone ?? null,
    location: p?.location ?? null,
    bio: p?.bio ?? null,
    skills: p?.skills ?? [],
    linkedinUrl: p?.linkedinUrl ?? null,
  }
}

const serializeFull = (user) => ({
  ...serializePublic(user),
  dateOfBirth: isoDate(user.profile?.dateOfBirth),
  emergencyContactName: user.profile?.emergencyContactName ?? null,
  emergencyContactPhone: user.profile?.emergencyContactPhone ?? null,
})

const include = { profile: true, role: true }

// Active members only; the same list for everyone, so it is cached per organization.
export const listTeam = (organizationId) =>
  remember(keys.team(organizationId), TTL.LIST, async () => {
    const users = await prisma.user.findMany({ where: { organizationId, isActive: true }, include })
    return users
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
      .map(serializePublic)
  })

const findMember = async (organizationId, id) => {
  const user = await prisma.user.findFirst({ where: { id, organizationId }, include })
  if (!user) throw new ApiError(404, 'Member not found')
  return user
}

// Private details (date of birth, emergency contact) only for the member and admins.
export const getMember = async (req, id) => {
  const user = await findMember(req.orgId, id)
  const full = user.id === req.user.id || req.permissions.has(PRIVATE_VIEW)
  return { ...(full ? serializeFull(user) : serializePublic(user)), canSeePrivate: full }
}

const saveProfile = (organizationId, userId, data) =>
  prisma.memberProfile.upsert({
    where: { userId },
    create: { organizationId, userId, ...data },
    update: data,
  })

export const updateMyProfile = async (req, body) => {
  const { experienceYears, experienceMonths, dateOfBirth, dateOfJoining, skills, ...rest } = body
  const data = { ...rest, dateOfBirth: toDbDate(dateOfBirth), dateOfJoining: toDbDate(dateOfJoining) }

  if (experienceYears !== undefined || experienceMonths !== undefined) {
    const blank = experienceYears == null && experienceMonths == null
    data.experienceMonths = blank ? null : (experienceYears ?? 0) * 12 + (experienceMonths ?? 0)
    data.experienceAsOf = blank ? null : today()
  }
  if (skills !== undefined) {
    // Case-insensitive de-duplication, keeping the first spelling.
    const seen = new Set()
    data.skills = skills.filter((s) => !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
  }

  await saveProfile(req.orgId, req.user.id, data)
  await invalidate(keys.team(req.orgId))
  return getMember(req, req.user.id)
}

// Refuses a reporting line that would loop back to the member (A → B → A).
const assertNoLoop = async (organizationId, memberId, managerId) => {
  if (managerId === memberId) throw new ApiError(400, 'A member cannot report to themselves')
  const profiles = await prisma.memberProfile.findMany({ where: { organizationId }, select: { userId: true, reportsToId: true } })
  const managerOf = new Map(profiles.map((p) => [p.userId, p.reportsToId]))
  for (let id = managerId, steps = 0; id && steps < profiles.length + 1; id = managerOf.get(id), steps++) {
    if (id === memberId) {
      throw new ApiError(400, 'That would create a loop: this person already reports to them, directly or indirectly')
    }
  }
}

export const updateTeamMember = async (req, id, body) => {
  const { orgId, user: actor } = req
  const member = await findMember(orgId, id)
  const { reportsToId, dateOfJoining, ...rest } = body
  const data = { ...rest, dateOfJoining: toDbDate(dateOfJoining) }

  if (reportsToId !== undefined) {
    if (reportsToId) {
      const manager = await prisma.user.findFirst({ where: { id: reportsToId, organizationId: orgId, isActive: true } })
      if (!manager) throw new ApiError(400, 'Choose an active member of your organization')
      await assertNoLoop(orgId, member.id, manager.id)
    }
    data.reportsToId = reportsToId
  }

  await saveProfile(orgId, member.id, data)
  await invalidate(keys.team(orgId))
  await logActivity({ organizationId: orgId, actorId: actor.id, action: 'updated the team details of', target: member.name })
  return getMember(req, member.id)
}
