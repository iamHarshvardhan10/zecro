import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { onlineUsers, publish } from './connectRealtime.js'
import { notify } from './notification.service.js'

// Zecroo Connect: the organization's own team chat (see the Chat* models).
//
// Who can do what:
//   every member      chats when Connect is on: reads public channels, joins them, creates channels
//                     (unless Settings turned that off), starts DMs, posts, replies in threads, reacts,
//                     pins, saves, uploads files, searches what they can read, sets a status
//   channel admins    (the creator, and anyone they make admin) rename the channel, set its topic,
//                     add and remove members, archive it
//   connect.manage    Settings → Integrations → Zecroo Connect, and everything a channel admin can do
//                     on every channel; deletes channels and anyone's messages
//
// Private channels and DMs are visible only to their members, even to connect.manage.

const MANAGE = 'connect.manage'
const MAX_BODY = 4000
const PAGE = 50
const MAX_DM_PEOPLE = 9 // including you
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const APP_EVENTS = ['deal_won', 'proposal_accepted', 'proposal_declined', 'invoice_payment', 'leave_requested', 'member_joined']

const canManage = (req) => req.permissions.has(MANAGE)
const person = (u) => (u ? { id: u.id, name: u.name } : null)

// ---------- Settings ----------

const DEFAULT_SETTINGS = { enabled: true, membersCanCreate: true, updatesChannelId: null, updateEvents: APP_EVENTS.filter((e) => e !== 'proposal_declined') }

export const loadSettings = async (organizationId) => {
  const row = await prisma.chatSettings.findUnique({ where: { organizationId } })
  return row
    ? { enabled: row.enabled, membersCanCreate: row.membersCanCreate, updatesChannelId: row.updatesChannelId, updateEvents: row.updateEvents }
    : { ...DEFAULT_SETTINGS }
}

const assertEnabled = async (req) => {
  const settings = await loadSettings(req.orgId)
  if (!settings.enabled) throw new ApiError(403, 'Zecroo Connect is turned off for your organization. An admin can turn it on in Settings → Integrations.')
  return settings
}

export const getSettings = async (req) => {
  const [settings, channels] = await Promise.all([
    loadSettings(req.orgId),
    prisma.chatChannel.findMany({
      where: { organizationId: req.orgId, kind: 'public', archivedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ])
  const stats = await prisma.$transaction([
    prisma.chatChannel.count({ where: { organizationId: req.orgId, kind: { not: 'direct' }, archivedAt: null } }),
    prisma.chatMessage.count({ where: { organizationId: req.orgId, deletedAt: null } }),
  ])
  return { ...settings, channels, events: APP_EVENTS, stats: { channels: stats[0], messages: stats[1] } }
}

export const updateSettings = async (req, data) => {
  if (data.updatesChannelId) {
    const ok = await prisma.chatChannel.findFirst({
      where: { id: data.updatesChannelId, organizationId: req.orgId, kind: 'public', archivedAt: null },
    })
    if (!ok) throw new ApiError(400, 'Choose an open public channel for app updates')
  }
  await prisma.chatSettings.upsert({
    where: { organizationId: req.orgId },
    create: { ...DEFAULT_SETTINGS, ...data, organizationId: req.orgId },
    update: data,
  })
  publish(await memberIdsOfOrg(req.orgId), { type: 'settings' })
  return getSettings(req)
}

// ---------- Workspace ----------

const memberIdsOfOrg = async (organizationId) =>
  (await prisma.user.findMany({ where: { organizationId, isActive: true }, select: { id: true } })).map((u) => u.id)

/**
 * First visit: #general (everyone, can't leave) and #random. After that, members who joined the
 * organization since are added to the default channels.
 */
const ensureWorkspace = async (req) => {
  const count = await prisma.chatChannel.count({ where: { organizationId: req.orgId, kind: { not: 'direct' } } })
  const userIds = await memberIdsOfOrg(req.orgId)
  if (!count) {
    for (const [name, topic, isDefault] of [
      ['general', 'Company-wide announcements and work-based matters', true],
      ['random', 'Non-work banter and water cooler conversation', false],
    ]) {
      await prisma.chatChannel
        .create({
          data: {
            organizationId: req.orgId,
            kind: 'public',
            name,
            topic,
            isDefault,
            createdById: req.user.id,
            members: { create: userIds.map((userId) => ({ userId, isAdmin: userId === req.user.id })) },
          },
        })
        .catch((err) => {
          if (err.code !== 'P2002') throw err // another tab created it at the same moment
        })
    }
    return
  }
  const defaults = await prisma.chatChannel.findMany({
    where: { organizationId: req.orgId, isDefault: true, archivedAt: null },
    select: { id: true },
  })
  if (defaults.length) {
    await prisma.chatMember.createMany({
      data: defaults.flatMap((c) => userIds.map((userId) => ({ channelId: c.id, userId }))),
      skipDuplicates: true,
    })
  }
}

// ---------- Channels ----------

const memberInclude = { user: { select: { id: true, name: true, isActive: true } } }

/** Unread and mention counts per channel for this member (system messages and their own don't count). */
const unreadCounts = async (req) => {
  const rows = await prisma.$queryRaw`
    SELECT m."channelId" AS "channelId",
           COUNT(*)::int AS unread,
           COUNT(*) FILTER (WHERE ${req.user.id} = ANY(m."mentions") OR m."mentionsAll")::int AS mentions
    FROM "ChatMessage" m
    JOIN "ChatMember" cm ON cm."channelId" = m."channelId" AND cm."userId" = ${req.user.id}
    WHERE m."organizationId" = ${req.orgId}
      AND m."createdAt" > cm."lastReadAt"
      AND m."deletedAt" IS NULL
      AND m."kind" <> 'system'
      AND (m."userId" IS NULL OR m."userId" <> ${req.user.id})
      AND (m."parentId" IS NULL OR m."alsoInChannel" OR ${req.user.id} = ANY(m."mentions"))
    GROUP BY m."channelId"`
  return new Map(rows.map((r) => [r.channelId, { unread: r.unread, mentions: r.mentions }]))
}

const channelOut = (req, c, counts) => {
  const me = c.members?.find((m) => m.userId === req.user.id) ?? null
  const isManager = canManage(req) && c.kind !== 'direct'
  return {
    id: c.id,
    kind: c.kind,
    name: c.name,
    topic: c.topic,
    description: c.description,
    isDefault: c.isDefault,
    archivedAt: c.archivedAt,
    lastMessageAt: c.lastMessageAt,
    createdAt: c.createdAt,
    createdBy: person(c.createdBy),
    memberCount: c._count?.members ?? c.members?.length ?? 0,
    // DMs: who's in it, so the name can be shown ("Asha, Ravi").
    memberIds: c.kind === 'direct' ? c.members.map((m) => m.userId) : undefined,
    isMember: !!me,
    isAdmin: !!me?.isAdmin,
    canManage: c.kind !== 'direct' && (isManager || !!me?.isAdmin),
    muted: me?.muted ?? false,
    starred: me?.starred ?? false,
    lastReadAt: me?.lastReadAt ?? null,
    unread: counts?.unread ?? 0,
    mentions: counts?.mentions ?? 0,
  }
}

/** The channel plus this member's membership; throws if they may not see it. */
const loadChannel = async (req, id, { include } = {}) => {
  const channel = await prisma.chatChannel.findFirst({
    where: { id, organizationId: req.orgId },
    include: { members: { include: memberInclude }, createdBy: { select: { id: true, name: true } }, ...include },
  })
  const me = channel?.members.find((m) => m.userId === req.user.id)
  if (!channel || (channel.kind !== 'public' && !me)) throw new ApiError(404, 'Channel not found')
  return { channel, me }
}

const assertCanManageChannel = (req, channel, me) => {
  if (channel.kind === 'direct') throw new ApiError(400, 'Direct messages have no settings')
  if (!canManage(req) && !me?.isAdmin) throw new ApiError(403, 'Only channel admins can do this')
}

const assertCanPost = (channel, me) => {
  if (channel.archivedAt) throw new ApiError(409, 'This channel is archived. Unarchive it to post.')
  if (!me) throw new ApiError(403, 'Join the channel to post in it')
}

const notifyChannelsChanged = (userIds) => publish(userIds, { type: 'channels' })

/** What a member's Connect sidebar needs: settings, people, their channels and DMs with unread counts. */
export const bootstrap = async (req) => {
  const settings = await assertEnabled(req)
  await ensureWorkspace(req)
  const [users, memberships, counts, profiles] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: req.orgId },
      select: { id: true, name: true, email: true, isActive: true, profile: { select: { designation: true, department: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.chatChannel.findMany({
      where: { organizationId: req.orgId, members: { some: { userId: req.user.id } } },
      include: { members: { select: { userId: true, isAdmin: true, muted: true, starred: true, lastReadAt: true } }, createdBy: { select: { id: true, name: true } } },
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }],
    }),
    unreadCounts(req),
    prisma.chatProfile.findMany({ where: { user: { organizationId: req.orgId } } }),
  ])
  const online = await onlineUsers(users.filter((u) => u.isActive).map((u) => u.id))
  const profileOf = new Map(profiles.map((p) => [p.userId, p]))
  return {
    settings: { enabled: settings.enabled, membersCanCreate: settings.membersCanCreate, canManage: canManage(req) },
    meId: req.user.id,
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      designation: u.profile?.designation ?? null,
      department: u.profile?.department ?? null,
      online: online.has(u.id),
      status: statusOut(profileOf.get(u.id)),
    })),
    channels: memberships.map((c) => channelOut(req, c, counts.get(c.id))),
  }
}

/** Unread totals only, for the app sidebar badge. */
export const unreadSummary = async (req) => {
  const settings = await loadSettings(req.orgId)
  if (!settings.enabled) return { enabled: false, unread: 0, mentions: 0, dnd: false }
  const [counts, mine, profile] = await Promise.all([
    unreadCounts(req),
    prisma.chatMember.findMany({ where: { userId: req.user.id }, select: { channelId: true, muted: true, channel: { select: { kind: true } } } }),
    prisma.chatProfile.findUnique({ where: { userId: req.user.id }, select: { dndUntil: true } }),
  ])
  let unread = 0
  let mentions = 0
  for (const m of mine) {
    const c = counts.get(m.channelId)
    if (!c) continue
    if (!m.muted) unread += c.unread
    // Every message in a DM is for you.
    mentions += m.channel.kind === 'direct' ? c.unread : c.mentions
  }
  // dnd: the member paused notifications, so the browser shouldn't pop any up.
  return { enabled: true, unread, mentions, dnd: !!profile?.dndUntil && profile.dndUntil > new Date() }
}

export const browseChannels = async (req, { archived }) => {
  await assertEnabled(req)
  const channels = await prisma.chatChannel.findMany({
    where: {
      organizationId: req.orgId,
      archivedAt: archived ? { not: null } : null,
      OR: [{ kind: 'public' }, { kind: 'private', members: { some: { userId: req.user.id } } }],
    },
    include: {
      members: { where: { userId: req.user.id }, select: { userId: true, isAdmin: true, muted: true, starred: true, lastReadAt: true } },
      createdBy: { select: { id: true, name: true } },
      _count: { select: { members: true } },
    },
    orderBy: { name: 'asc' },
  })
  return channels.map((c) => channelOut(req, c))
}

export const getChannel = async (req, id) => {
  await assertEnabled(req)
  const { channel } = await loadChannel(req, id)
  const [pinned, files] = await Promise.all([
    prisma.chatMessage.count({ where: { channelId: id, pinnedAt: { not: null }, deletedAt: null } }),
    prisma.chatAttachment.count({ where: { message: { channelId: id, deletedAt: null } } }),
  ])
  return {
    ...channelOut(req, channel),
    members: channel.members
      .filter((m) => m.user.isActive)
      .map((m) => ({ id: m.user.id, name: m.user.name, isAdmin: m.isAdmin, joinedAt: m.joinedAt }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    pinnedCount: pinned,
    fileCount: files,
  }
}

const cleanName = (name) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

const validName = (name) => {
  const clean = cleanName(name)
  if (clean.length < 2) throw new ApiError(400, 'Channel names need at least 2 letters or numbers')
  if (clean.length > 60) throw new ApiError(400, 'Channel names can be at most 60 characters')
  return clean
}

const activeMemberIds = async (req, ids) => {
  if (!ids?.length) return []
  const users = await prisma.user.findMany({ where: { id: { in: ids }, organizationId: req.orgId, isActive: true }, select: { id: true } })
  return users.map((u) => u.id)
}

const systemMessage = (channelId, organizationId, userId, body) =>
  prisma.chatMessage.create({ data: { organizationId, channelId, userId, body, kind: 'system' } })

export const createChannel = async (req, { name, kind, topic, description, memberIds }) => {
  const settings = await assertEnabled(req)
  if (!settings.membersCanCreate && !canManage(req)) throw new ApiError(403, 'Only admins can create channels in your organization')
  const clean = validName(name)
  // Like Slack, people join public channels themselves; the creator can add a few to start with.
  const ids = [...new Set([req.user.id, ...(await activeMemberIds(req, memberIds))])]
  try {
    const channel = await prisma.chatChannel.create({
      data: {
        organizationId: req.orgId,
        kind,
        name: clean,
        topic: topic ?? null,
        description: description ?? null,
        createdById: req.user.id,
        members: { create: ids.map((userId) => ({ userId, isAdmin: userId === req.user.id })) },
      },
    })
    await systemMessage(channel.id, req.orgId, req.user.id, `created #${clean}`)
    notifyChannelsChanged(ids)
    return getChannel(req, channel.id)
  } catch (err) {
    if (err.code === 'P2002') throw new ApiError(409, `#${clean} already exists. Pick another name, or join it from Browse channels.`)
    throw err
  }
}

/** Opens (or reuses) the DM between you and these people. */
export const openDirect = async (req, { userIds }) => {
  await assertEnabled(req)
  const others = (await activeMemberIds(req, userIds)).filter((id) => id !== req.user.id)
  if (others.length !== new Set(userIds.filter((id) => id !== req.user.id)).size) throw new ApiError(400, 'Some of those people are no longer members')
  const ids = [...new Set([req.user.id, ...others])].sort()
  if (ids.length > MAX_DM_PEOPLE) throw new ApiError(400, `A group message can have at most ${MAX_DM_PEOPLE} people. Create a private channel instead.`)
  const dmKey = ids.join(':')
  let channel = await prisma.chatChannel.findUnique({ where: { organizationId_dmKey: { organizationId: req.orgId, dmKey } } })
  if (!channel) {
    try {
      channel = await prisma.chatChannel.create({
        data: { organizationId: req.orgId, kind: 'direct', dmKey, createdById: req.user.id, members: { create: ids.map((userId) => ({ userId })) } },
      })
    } catch (err) {
      if (err.code !== 'P2002') throw err
      channel = await prisma.chatChannel.findUnique({ where: { organizationId_dmKey: { organizationId: req.orgId, dmKey } } })
    }
  }
  notifyChannelsChanged([req.user.id])
  return getChannel(req, channel.id)
}

export const updateChannel = async (req, id, data) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  assertCanManageChannel(req, channel, me)
  const update = {}
  const notes = []
  if (data.name !== undefined) {
    const clean = validName(data.name)
    if (clean !== channel.name) {
      if (channel.isDefault && clean !== channel.name && !canManage(req)) throw new ApiError(403, 'Only admins can rename a default channel')
      update.name = clean
      notes.push(`renamed the channel to #${clean}`)
    }
  }
  if (data.topic !== undefined && data.topic !== channel.topic) {
    update.topic = data.topic
    notes.push(data.topic ? `set the topic: ${data.topic}` : 'cleared the topic')
  }
  if (data.description !== undefined) update.description = data.description
  if (data.kind && data.kind !== channel.kind) {
    if (!canManage(req)) throw new ApiError(403, 'Only admins can change a channel between public and private')
    if (channel.isDefault && data.kind === 'private') throw new ApiError(400, 'A default channel stays public')
    update.kind = data.kind
    notes.push(`made the channel ${data.kind}`)
  }
  try {
    await prisma.chatChannel.update({ where: { id }, data: update })
  } catch (err) {
    if (err.code === 'P2002') throw new ApiError(409, `#${update.name} already exists`)
    throw err
  }
  for (const note of notes) await postSystem(req, channel, note)
  notifyChannelsChanged(channel.members.map((m) => m.userId))
  return getChannel(req, id)
}

export const setArchived = async (req, id, archived) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  assertCanManageChannel(req, channel, me)
  if (channel.isDefault && archived) throw new ApiError(400, `#${channel.name} is a default channel and can't be archived`)
  await prisma.chatChannel.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } })
  await postSystem(req, { ...channel, archivedAt: null }, archived ? 'archived the channel' : 'unarchived the channel')
  notifyChannelsChanged(channel.members.map((m) => m.userId))
  return getChannel(req, id)
}

export const removeChannel = async (req, id) => {
  if (!canManage(req)) throw new ApiError(403, 'Only admins can delete channels')
  const { channel } = await loadChannel(req, id)
  if (channel.kind === 'direct') throw new ApiError(400, 'Direct messages can’t be deleted')
  if (channel.isDefault) throw new ApiError(400, `#${channel.name} is a default channel and can't be deleted`)
  await prisma.chatChannel.delete({ where: { id } })
  await prisma.chatSettings.updateMany({ where: { organizationId: req.orgId, updatesChannelId: id }, data: { updatesChannelId: null } })
  notifyChannelsChanged(channel.members.map((m) => m.userId))
}

export const join = async (req, id) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  if (me) return getChannel(req, id)
  if (channel.kind !== 'public') throw new ApiError(403, 'Ask a member to add you to this channel')
  if (channel.archivedAt) throw new ApiError(409, 'This channel is archived')
  await prisma.chatMember.create({ data: { channelId: id, userId: req.user.id } }).catch((err) => {
    if (err.code !== 'P2002') throw err
  })
  await postSystem(req, channel, 'joined the channel', { force: true })
  notifyChannelsChanged([req.user.id])
  return getChannel(req, id)
}

export const leave = async (req, id) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  if (!me) return
  if (channel.kind === 'direct') throw new ApiError(400, 'You can’t leave a direct message; close it instead')
  if (channel.isDefault) throw new ApiError(400, `Everyone stays in #${channel.name}`)
  const admins = channel.members.filter((m) => m.isAdmin && m.user.isActive)
  if (channel.kind === 'private' && me.isAdmin && admins.length === 1 && channel.members.length > 1) {
    throw new ApiError(400, 'You’re the only admin. Make someone else an admin before leaving.')
  }
  await postSystem(req, channel, 'left the channel')
  await prisma.chatMember.delete({ where: { id: me.id } })
  notifyChannelsChanged([req.user.id])
}

export const addMembers = async (req, id, { userIds }) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  if (channel.kind === 'direct') throw new ApiError(400, 'Start a new group message to add people')
  // In a public channel any member can add people; in a private one, only admins.
  if (channel.kind === 'private') assertCanManageChannel(req, channel, me)
  else assertCanPost(channel, me)
  const existing = new Set(channel.members.map((m) => m.userId))
  const ids = (await activeMemberIds(req, userIds)).filter((uid) => !existing.has(uid))
  if (!ids.length) return getChannel(req, id)
  await prisma.chatMember.createMany({ data: ids.map((userId) => ({ channelId: id, userId })), skipDuplicates: true })
  const names = (await prisma.user.findMany({ where: { id: { in: ids } }, select: { name: true } })).map((u) => u.name)
  await postSystem(req, channel, `added ${names.join(', ')}`, { extraRecipients: ids })
  notifyChannelsChanged(ids)
  return getChannel(req, id)
}

export const removeMember = async (req, id, userId) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  if (userId === req.user.id) return leave(req, id)
  assertCanManageChannel(req, channel, me)
  if (channel.isDefault) throw new ApiError(400, `Everyone stays in #${channel.name}`)
  const member = channel.members.find((m) => m.userId === userId)
  if (!member) return getChannel(req, id)
  await prisma.chatMember.delete({ where: { id: member.id } })
  await postSystem(req, channel, `removed ${member.user.name}`)
  notifyChannelsChanged([userId])
  return getChannel(req, id)
}

export const setMemberAdmin = async (req, id, userId, isAdmin) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, id)
  assertCanManageChannel(req, channel, me)
  const member = channel.members.find((m) => m.userId === userId)
  if (!member) throw new ApiError(404, 'They aren’t in this channel')
  await prisma.chatMember.update({ where: { id: member.id }, data: { isAdmin } })
  notifyChannelsChanged([userId])
  return getChannel(req, id)
}

/** Mute / star for this member. */
export const updateMembership = async (req, id, data) => {
  const { me } = await loadChannel(req, id)
  if (!me) throw new ApiError(400, 'Join the channel first')
  await prisma.chatMember.update({ where: { id: me.id }, data })
  notifyChannelsChanged([req.user.id])
  return { ok: true }
}

export const markRead = async (req, id) => {
  const { me } = await loadChannel(req, id)
  if (!me) return { lastReadAt: null }
  const lastReadAt = new Date()
  await prisma.chatMember.update({ where: { id: me.id }, data: { lastReadAt } })
  publish([req.user.id], { type: 'read', channelId: id, lastReadAt })
  return { lastReadAt }
}

// ---------- Messages ----------

const messageInclude = (userId) => ({
  user: { select: { id: true, name: true } },
  pinnedBy: { select: { id: true, name: true } },
  reactions: { select: { emoji: true, userId: true }, orderBy: { createdAt: 'asc' } },
  attachments: { select: { id: true, name: true, contentType: true, size: true } },
  savedBy: { where: { userId }, select: { id: true } },
})

const groupReactions = (reactions) => {
  const map = new Map()
  for (const r of reactions) {
    if (!map.has(r.emoji)) map.set(r.emoji, [])
    map.get(r.emoji).push(r.userId)
  }
  return [...map].map(([emoji, userIds]) => ({ emoji, count: userIds.length, userIds }))
}

/** A message as every member sees it (broadcasts use this; `saved` is per member). */
const messageOut = (m) => ({
  id: m.id,
  channelId: m.channelId,
  parentId: m.parentId,
  user: person(m.user),
  body: m.deletedAt ? '' : m.body,
  kind: m.kind,
  mentions: m.mentions,
  mentionsAll: m.mentionsAll,
  alsoInChannel: m.alsoInChannel,
  replyCount: m.replyCount,
  lastReplyAt: m.lastReplyAt,
  replyUserIds: m.replyUserIds,
  meta: m.meta,
  editedAt: m.editedAt,
  deletedAt: m.deletedAt,
  pinnedAt: m.pinnedAt,
  pinnedBy: person(m.pinnedBy),
  createdAt: m.createdAt,
  reactions: groupReactions(m.reactions ?? []),
  attachments: m.deletedAt ? [] : (m.attachments ?? []),
})

/** messageOut plus whether the signed-in member saved it (raw must include savedBy for them). */
const withSaved = (raw) => ({ ...messageOut(raw), saved: !!raw.savedBy?.length })

const recipientsOf = async (channelId) =>
  (await prisma.chatMember.findMany({ where: { channelId }, select: { userId: true } })).map((m) => m.userId)

/** Sends a fresh copy of a message to everyone in its channel. */
const broadcastMessage = async (type, messageId, channelId) => {
  const m = await prisma.chatMessage.findUnique({ where: { id: messageId }, include: messageInclude('-') })
  if (!m) return
  publish(await recipientsOf(channelId), { type, message: messageOut(m) })
}

const postSystem = async (req, channel, body, { force = false, extraRecipients = [] } = {}) => {
  if (channel.archivedAt && !force) return
  const m = await systemMessage(channel.id, req.orgId, req.user.id, body)
  await prisma.chatChannel.update({ where: { id: channel.id }, data: { lastMessageAt: m.createdAt } })
  const full = await prisma.chatMessage.findUnique({ where: { id: m.id }, include: messageInclude('-') })
  publish([...(await recipientsOf(channel.id)), ...extraRecipients], { type: 'message.created', message: messageOut(full) })
}

/** Mentions in a body: <@userId> for people in the organization, <!channel> / <!here> for everyone. */
const parseMentions = async (req, body) => {
  const ids = [...new Set([...body.matchAll(/<@([0-9a-f-]{36})>/g)].map((m) => m[1]))]
  const valid = ids.length
    ? (await prisma.user.findMany({ where: { id: { in: ids }, organizationId: req.orgId }, select: { id: true } })).map((u) => u.id)
    : []
  return { mentions: valid, mentionsAll: /<!(channel|here)>/.test(body) }
}

export const listMessages = async (req, channelId, { before, after, around, limit = PAGE }) => {
  await assertEnabled(req)
  await loadChannel(req, channelId)
  const where = { channelId, OR: [{ parentId: null }, { alsoInChannel: true }] }
  const include = messageInclude(req.user.id)
  let rows
  let hasMore = false
  let hasNewer = false
  if (around) {
    const target = await prisma.chatMessage.findFirst({ where: { id: around, channelId } })
    if (!target) throw new ApiError(404, 'Message not found')
    const at = target.parentId ? (await prisma.chatMessage.findUnique({ where: { id: target.parentId } })).createdAt : target.createdAt
    const [older, newer] = await Promise.all([
      prisma.chatMessage.findMany({ where: { ...where, createdAt: { lt: at } }, include, orderBy: { createdAt: 'desc' }, take: limit / 2 + 1 }),
      prisma.chatMessage.findMany({ where: { ...where, createdAt: { gte: at } }, include, orderBy: { createdAt: 'asc' }, take: limit / 2 + 1 }),
    ])
    hasMore = older.length > limit / 2
    hasNewer = newer.length > limit / 2
    rows = [...older.slice(0, limit / 2).reverse(), ...newer.slice(0, limit / 2)]
  } else if (after) {
    const found = await prisma.chatMessage.findMany({
      where: { ...where, createdAt: { gt: new Date(after) } },
      include,
      orderBy: { createdAt: 'asc' },
      take: limit + 1,
    })
    hasNewer = found.length > limit
    rows = found.slice(0, limit)
  } else {
    const found = await prisma.chatMessage.findMany({
      where: { ...where, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      include,
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
    })
    hasMore = found.length > limit
    rows = found.slice(0, limit).reverse()
  }
  return { messages: rows.map((m) => withSaved(m)), hasMore, hasNewer }
}

export const getThread = async (req, messageId) => {
  await assertEnabled(req)
  const parent = await prisma.chatMessage.findFirst({ where: { id: messageId, organizationId: req.orgId }, include: messageInclude(req.user.id) })
  if (!parent || parent.parentId) throw new ApiError(404, 'Thread not found')
  await loadChannel(req, parent.channelId)
  const replies = await prisma.chatMessage.findMany({
    where: { parentId: parent.id },
    include: messageInclude(req.user.id),
    orderBy: { createdAt: 'asc' },
  })
  return { parent: withSaved(parent), replies: replies.map((r) => withSaved(r)) }
}

/** The message without markup, with names instead of mention tokens. */
const previewText = (text, members) => {
  const names = new Map(members.map((m) => [m.userId, m.user.name]))
  return text
    .replace(/<@([0-9a-f-]{36})>/g, (_, id) => `@${names.get(id) ?? 'someone'}`)
    .replace(/<!(channel|here)>/g, '@$1')
    .replace(/[*~`]/g, '')
    .replace(/\s+/g, ' ')
}

/**
 * Pops the message up for the others in the channel (muted: never). Direct messages, mentions and
 * replies in your threads are one kind, everything else in a channel another, so members can switch
 * the second off. A thread reply only concerns the people in the thread and those it mentions.
 */
const notifyMessage = (req, channel, message, parent, fileCount) => {
  const followers = new Set(parent ? [parent.userId, ...parent.replyUserIds] : [])
  const direct = []
  const others = []
  for (const m of channel.members) {
    if (m.muted || m.userId === req.user.id) continue
    if (channel.kind === 'direct' || message.mentionsAll || message.mentions.includes(m.userId) || followers.has(m.userId)) direct.push(m.userId)
    else if (!parent || message.alsoInChannel) others.push(m.userId)
  }
  const where = channel.kind === 'direct' ? (channel.members.length > 2 ? ' (group)' : '') : ` in #${channel.name}`
  const content = {
    title: `${req.user.name}${where}`,
    body: previewText(message.body, channel.members) || (fileCount === 1 ? 'Sent a file' : `Sent ${fileCount} files`),
    href: `/dashboard/connect?c=${channel.id}${parent ? `&t=${parent.id}` : ''}&m=${message.id}`,
    tag: `chat:${channel.id}`,
    store: false, // Connect keeps its own unread list
  }
  notify(req.orgId, direct, { ...content, kind: 'direct' })
  notify(req.orgId, others, { ...content, kind: 'channel' })
}

export const postMessage = async (req, channelId, { body = '', parentId, alsoInChannel, attachmentIds = [] }) => {
  await assertEnabled(req)
  const { channel, me } = await loadChannel(req, channelId)
  assertCanPost(channel, me)
  const text = body.trim()
  if (!text && !attachmentIds.length) throw new ApiError(400, 'Write a message or attach a file')
  if (text.length > MAX_BODY) throw new ApiError(400, `Messages can be at most ${MAX_BODY} characters`)

  let parent = null
  if (parentId) {
    parent = await prisma.chatMessage.findFirst({ where: { id: parentId, channelId } })
    if (!parent || parent.parentId) throw new ApiError(400, 'You can only reply to a message in this channel')
    if (parent.deletedAt && !parent.replyCount) throw new ApiError(409, 'That message was deleted')
  }
  const files = attachmentIds.length
    ? await prisma.chatAttachment.findMany({ where: { id: { in: attachmentIds }, organizationId: req.orgId, uploadedById: req.user.id, messageId: null } })
    : []
  if (files.length !== new Set(attachmentIds).size) throw new ApiError(400, 'One of the files is missing. Upload it again.')

  const { mentions, mentionsAll } = await parseMentions(req, text)
  const message = await prisma.$transaction(async (tx) => {
    const m = await tx.chatMessage.create({
      data: { organizationId: req.orgId, channelId, userId: req.user.id, parentId: parent?.id ?? null, body: text, mentions, mentionsAll, alsoInChannel: !!(parent && alsoInChannel) },
    })
    if (files.length) await tx.chatAttachment.updateMany({ where: { id: { in: files.map((f) => f.id) } }, data: { messageId: m.id } })
    if (parent) {
      await tx.chatMessage.update({
        where: { id: parent.id },
        data: {
          replyCount: { increment: 1 },
          lastReplyAt: m.createdAt,
          replyUserIds: parent.replyUserIds.includes(req.user.id) ? undefined : { push: req.user.id },
        },
      })
    }
    if (!parent || alsoInChannel) await tx.chatChannel.update({ where: { id: channelId }, data: { lastMessageAt: m.createdAt } })
    // Posting means you've read the channel.
    await tx.chatMember.update({ where: { id: me.id }, data: { lastReadAt: m.createdAt } })
    return m
  })

  await broadcastMessage('message.created', message.id, channelId)
  if (parent) await broadcastMessage('message.updated', parent.id, channelId)
  notifyMessage(req, channel, message, parent, files.length)
  const full = await prisma.chatMessage.findUnique({ where: { id: message.id }, include: messageInclude(req.user.id) })
  return withSaved(full)
}

const findMessage = async (req, id) => {
  const m = await prisma.chatMessage.findFirst({ where: { id, organizationId: req.orgId } })
  if (!m) throw new ApiError(404, 'Message not found')
  const { channel, me } = await loadChannel(req, m.channelId)
  return { message: m, channel, me }
}

export const editMessage = async (req, id, { body }) => {
  await assertEnabled(req)
  const { message, channel } = await findMessage(req, id)
  if (message.userId !== req.user.id || message.kind !== 'message') throw new ApiError(403, 'You can only edit your own messages')
  if (message.deletedAt) throw new ApiError(409, 'This message was deleted')
  if (channel.archivedAt) throw new ApiError(409, 'This channel is archived')
  const text = body.trim()
  if (!text) throw new ApiError(400, 'A message can’t be empty. Delete it instead.')
  if (text.length > MAX_BODY) throw new ApiError(400, `Messages can be at most ${MAX_BODY} characters`)
  const { mentions, mentionsAll } = await parseMentions(req, text)
  await prisma.chatMessage.update({ where: { id }, data: { body: text, mentions, mentionsAll, editedAt: new Date() } })
  await broadcastMessage('message.updated', id, message.channelId)
  return { ok: true }
}

export const deleteMessage = async (req, id) => {
  await assertEnabled(req)
  const { message } = await findMessage(req, id)
  const own = message.userId === req.user.id && message.kind === 'message'
  if (!own && !canManage(req)) throw new ApiError(403, 'You can only delete your own messages')
  if (message.deletedAt) return
  await prisma.$transaction(async (tx) => {
    await tx.chatMessage.update({ where: { id }, data: { deletedAt: new Date(), body: '', pinnedAt: null, pinnedById: null } })
    await tx.chatAttachment.deleteMany({ where: { messageId: id } })
    await tx.chatSavedMessage.deleteMany({ where: { messageId: id } })
    await tx.chatReaction.deleteMany({ where: { messageId: id } })
    if (message.parentId) {
      await tx.chatMessage.update({ where: { id: message.parentId }, data: { replyCount: { decrement: 1 } } })
    }
  })
  publish(await recipientsOf(message.channelId), { type: 'message.deleted', id, channelId: message.channelId, parentId: message.parentId })
  if (message.parentId) await broadcastMessage('message.updated', message.parentId, message.channelId)
}

export const toggleReaction = async (req, id, { emoji }) => {
  await assertEnabled(req)
  const { message, channel, me } = await findMessage(req, id)
  assertCanPost(channel, me)
  if (message.deletedAt) throw new ApiError(409, 'This message was deleted')
  const existing = await prisma.chatReaction.findUnique({ where: { messageId_userId_emoji: { messageId: id, userId: req.user.id, emoji } } })
  if (existing) await prisma.chatReaction.delete({ where: { id: existing.id } })
  else {
    const kinds = await prisma.chatReaction.findMany({ where: { messageId: id }, distinct: ['emoji'], select: { emoji: true } })
    if (kinds.length >= 30) throw new ApiError(400, 'This message has too many different reactions')
    await prisma.chatReaction.create({ data: { messageId: id, userId: req.user.id, emoji } }).catch((err) => {
      if (err.code !== 'P2002') throw err
    })
  }
  await broadcastMessage('message.updated', id, message.channelId)
  return { ok: true }
}

export const setPinned = async (req, id, pinned) => {
  await assertEnabled(req)
  const { message, channel, me } = await findMessage(req, id)
  assertCanPost(channel, me)
  if (message.deletedAt) throw new ApiError(409, 'This message was deleted')
  await prisma.chatMessage.update({
    where: { id },
    data: pinned ? { pinnedAt: new Date(), pinnedById: req.user.id } : { pinnedAt: null, pinnedById: null },
  })
  await broadcastMessage('message.updated', id, message.channelId)
  if (pinned) await postSystem(req, channel, 'pinned a message to this channel')
  return { ok: true }
}

export const setSaved = async (req, id, saved) => {
  await findMessage(req, id)
  if (saved) {
    await prisma.chatSavedMessage.create({ data: { userId: req.user.id, messageId: id } }).catch((err) => {
      if (err.code !== 'P2002') throw err
    })
  } else {
    await prisma.chatSavedMessage.deleteMany({ where: { userId: req.user.id, messageId: id } })
  }
  return { saved }
}

// ---------- Lists: pins, files, saved, activity, search ----------

/** Channels this member may read: their channels and DMs, plus every public channel. */
const readableWhere = (req) => ({
  organizationId: req.orgId,
  OR: [{ kind: 'public' }, { members: { some: { userId: req.user.id } } }],
})

const withChannel = (req) => ({ ...messageInclude(req.user.id), channel: { select: { id: true, name: true, kind: true } } })
const listOut = (m) => ({ ...withSaved(m), channel: m.channel })

export const pins = async (req, channelId) => {
  await assertEnabled(req)
  await loadChannel(req, channelId)
  const rows = await prisma.chatMessage.findMany({
    where: { channelId, pinnedAt: { not: null }, deletedAt: null },
    include: withChannel(req),
    orderBy: { pinnedAt: 'desc' },
  })
  return rows.map(listOut)
}

export const files = async (req, channelId) => {
  await assertEnabled(req)
  await loadChannel(req, channelId)
  const rows = await prisma.chatAttachment.findMany({
    where: { message: { channelId, deletedAt: null } },
    select: { id: true, name: true, contentType: true, size: true, createdAt: true, messageId: true, uploadedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  return rows.map((f) => ({ ...f, uploadedBy: person(f.uploadedBy) }))
}

export const saved = async (req) => {
  await assertEnabled(req)
  const rows = await prisma.chatSavedMessage.findMany({
    where: { userId: req.user.id, message: { deletedAt: null, channel: readableWhere(req) } },
    include: { message: { include: withChannel(req) } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  return rows.map((s) => listOut(s.message))
}

/** Mentions of you, and replies in threads you started or replied to. */
export const activity = async (req) => {
  await assertEnabled(req)
  const mine = { channel: { members: { some: { userId: req.user.id } } } }
  const rows = await prisma.chatMessage.findMany({
    where: {
      organizationId: req.orgId,
      deletedAt: null,
      kind: { not: 'system' },
      ...mine,
      NOT: { userId: req.user.id },
      OR: [
        { mentions: { has: req.user.id } },
        { mentionsAll: true },
        { parent: { OR: [{ userId: req.user.id }, { replyUserIds: { has: req.user.id } }] } },
      ],
    },
    include: withChannel(req),
    orderBy: { createdAt: 'desc' },
    take: 60,
  })
  return rows.map((m) => ({
    ...listOut(m),
    reason: m.mentions.includes(req.user.id) ? 'mention' : m.parentId ? 'reply' : 'channel',
  }))
}

export const search = async (req, { q, channelId, userId }) => {
  await assertEnabled(req)
  const text = q.trim()
  const rows = await prisma.chatMessage.findMany({
    where: {
      organizationId: req.orgId,
      deletedAt: null,
      kind: { not: 'system' },
      channel: readableWhere(req),
      ...(channelId ? { channelId } : {}),
      ...(userId ? { userId } : {}),
      ...(text ? { body: { contains: text, mode: 'insensitive' } } : {}),
    },
    include: withChannel(req),
    orderBy: { createdAt: 'desc' },
    take: 40,
  })
  const channels = text
    ? await prisma.chatChannel.findMany({
        where: { organizationId: req.orgId, kind: { not: 'direct' }, name: { contains: text.toLowerCase().replace(/^#/, '') }, ...readableWhere(req) },
        select: { id: true, name: true, kind: true, topic: true, archivedAt: true },
        take: 8,
      })
    : []
  return { messages: rows.map(listOut), channels }
}

// ---------- Typing ----------

export const typing = async (req, channelId, { parentId }) => {
  const { me } = await loadChannel(req, channelId)
  if (!me) return
  const others = (await recipientsOf(channelId)).filter((id) => id !== req.user.id)
  publish(others, { type: 'typing', channelId, parentId: parentId ?? null, user: person(req.user) })
}

// ---------- Files ----------

// Blocked: things a browser would run if opened from our origin.
const BLOCKED_TYPES = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|application\/javascript|text\/javascript)/i
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp)|application\/pdf|video\/(mp4|webm)|audio\/(mpeg|ogg|wav))$/i

export const uploadFile = async (req, { name }, contentType, buffer) => {
  await assertEnabled(req)
  if (!buffer?.length) throw new ApiError(400, 'The file is empty')
  if (buffer.length > MAX_FILE_BYTES) throw new ApiError(400, 'Files can be at most 10 MB')
  const type = (contentType || 'application/octet-stream').split(';')[0].trim().toLowerCase()
  if (BLOCKED_TYPES.test(type)) throw new ApiError(400, 'HTML, SVG and script files can’t be shared. Zip them first.')
  // Uploads that never made it into a message are cleared after a day.
  prisma.chatAttachment
    .deleteMany({ where: { organizationId: req.orgId, messageId: null, createdAt: { lt: new Date(Date.now() - 86400000) } } })
    .catch(() => {})
  const file = await prisma.chatAttachment.create({
    data: { organizationId: req.orgId, uploadedById: req.user.id, name: name.slice(0, 200), contentType: type, size: buffer.length, data: buffer },
    select: { id: true, name: true, contentType: true, size: true },
  })
  return file
}

export const downloadFile = async (req, id) => {
  const file = await prisma.chatAttachment.findFirst({ where: { id, organizationId: req.orgId } })
  if (!file) throw new ApiError(404, 'File not found')
  if (file.messageId) {
    const message = await prisma.chatMessage.findUnique({ where: { id: file.messageId }, select: { channelId: true } })
    await loadChannel(req, message.channelId)
  } else if (file.uploadedById !== req.user.id) {
    throw new ApiError(404, 'File not found')
  }
  return { name: file.name, contentType: file.contentType, content: Buffer.from(file.data), inline: INLINE_TYPES.test(file.contentType) }
}

// ---------- Status ----------

const statusOut = (p) => {
  if (!p) return null
  const now = new Date()
  const statusLive = (p.statusText || p.statusEmoji) && (!p.statusUntil || p.statusUntil > now)
  const dnd = !!p.dndUntil && p.dndUntil > now
  if (!statusLive && !dnd) return null
  return {
    emoji: statusLive ? p.statusEmoji : null,
    text: statusLive ? p.statusText : null,
    until: statusLive ? p.statusUntil : null,
    dndUntil: dnd ? p.dndUntil : null,
  }
}

export const setStatus = async (req, { statusEmoji, statusText, statusUntil, dndUntil }) => {
  const data = {
    statusEmoji: statusEmoji ?? null,
    statusText: statusText ?? null,
    statusUntil: statusUntil ? new Date(statusUntil) : null,
    dndUntil: dndUntil ? new Date(dndUntil) : null,
  }
  const profile = await prisma.chatProfile.upsert({ where: { userId: req.user.id }, create: { userId: req.user.id, ...data }, update: data })
  const status = statusOut(profile)
  publish(await memberIdsOfOrg(req.orgId), { type: 'status', userId: req.user.id, status })
  return { status }
}
