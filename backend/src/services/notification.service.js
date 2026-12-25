import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { isPushConfigured, sendPush } from '../libs/push.js'
import ApiError from '../utils/ApiError.js'
import { publish } from './connectRealtime.js'

// Notifications. notify() is the one way to tell a member something:
//   1. it is saved for the bell menu (unless store: false);
//   2. open Zecroo tabs hear about it over the Connect live stream;
//   3. it pops up on every browser where they turned notifications on (Web Push), also when Zecroo
//      is closed.
// Members choose in Settings → Notifications which kinds pop up. "Pause notifications" in Connect
// (do not disturb) stops every popup; the bell menu still fills.

export const KINDS = [
  'direct', // direct messages, mentions, replies in your threads
  'channel', // other messages in your channels
  'meeting', // invitations, changes, starting soon, started, a guest waiting
  'schedule', // your own events, work blocks and deadlines
  'task', // tasks, discussion points, checklist items and follow-ups given to you or due
  'summary', // the morning list of what's pending
  'approval', // leave and expense requests to decide, and decisions on yours
  'business', // proposals and low stock
]

const LIST_SIZE = 40
const MAX_DEVICES = 10
const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

const out = (n) => ({ id: n.id, kind: n.kind, title: n.title, description: n.description, href: n.href, read: n.read, createdAt: n.createdAt })

/**
 * Notifies these members. Never throws: a notification problem must not break the action.
 *   kind        one of KINDS
 *   title, body, href   what it says and the page it opens
 *   except      a member to leave out (who did it)
 *   tag         a newer popup with the same tag replaces the older one
 *   dedupeKey   sent to each member once, ever (jobs, restarts, several servers)
 *   store       false: popup only
 *   ttl         seconds a switched-off device may still get it later
 * Returns how many members were notified.
 */
export const notify = async (organizationId, userIds, { kind, title, body = '', href = '/dashboard', except, tag, dedupeKey, store = true, ttl }) => {
  try {
    const ids = [...new Set(userIds)].filter((id) => id && id !== except)
    if (!ids.length) return 0
    const users = await prisma.user.findMany({
      where: { id: { in: ids }, organizationId, isActive: true },
      select: {
        id: true,
        pushSubscriptions: true,
        notificationSettings: { select: { mutedKinds: true } },
        chatProfile: { select: { dndUntil: true } },
      },
    })
    if (!users.length) return 0

    const content = { kind, title: cut(title, 120), description: cut(body, 240), href }
    let saved = null
    if (store) {
      const rows = await prisma.notification.createManyAndReturn({
        data: users.map((u) => ({ ...content, organizationId, userId: u.id, dedupeKey: dedupeKey ?? null })),
        skipDuplicates: true, // already sent under this dedupeKey
      })
      saved = new Map(rows.map((r) => [r.userId, r]))
    }

    const now = new Date()
    let count = 0
    for (const u of users) {
      const row = saved?.get(u.id)
      if (store && !row) continue
      count += 1
      const popup = !u.notificationSettings?.mutedKinds.includes(kind) && !(u.chatProfile?.dndUntil > now)
      const notification = row ? out(row) : { id: null, ...content, read: false, createdAt: now }
      publish([u.id], { type: 'notification', notification, tag: tag ?? null, popup })
      // Not awaited: the member who caused this shouldn't wait for the push services.
      if (popup) sendPush(u.pushSubscriptions, { title: content.title, body: content.description, href, tag: tag ?? row?.id }, { ttl })
    }
    return count
  } catch (err) {
    console.error(`[notifications] "${kind}" failed:`, err.message)
    return 0
  }
}

/** Active members holding a permission (the Owner always does). */
export const membersWith = async (organizationId, permission) => {
  const users = await prisma.user.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, role: { select: { isSystem: true, permissions: true } } },
  })
  return users.filter((u) => u.role.isSystem || u.role.permissions.includes(permission)).map((u) => u.id)
}

/** Like notify(), for everyone holding a permission. */
export const notifyPermission = async (organizationId, permission, message) => {
  try {
    return await notify(organizationId, await membersWith(organizationId, permission), message)
  } catch (err) {
    console.error('[notifications] failed:', err.message)
    return 0
  }
}

// ---------- The bell menu ----------

export const list = async (req) => {
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: LIST_SIZE }),
    prisma.notification.count({ where: { userId: req.user.id, read: false } }),
  ])
  return { notifications: rows.map(out), unread }
}

/** Marks one as read, or all of them without an id. Other open tabs follow. */
export const markRead = async (req, { id }) => {
  await prisma.notification.updateMany({ where: { userId: req.user.id, read: false, ...(id ? { id } : {}) }, data: { read: true } })
  publish([req.user.id], { type: 'notifications.read', id: id ?? null })
}

// ---------- Settings & devices ----------

export const getSettings = async (req) => {
  const row = await prisma.notificationSettings.findUnique({ where: { userId: req.user.id } })
  return {
    kinds: KINDS,
    mutedKinds: row?.mutedKinds ?? [],
    timeZone: row?.timeZone ?? null,
    // The browser needs it to subscribe; null = push isn't set up on this server.
    publicKey: isPushConfigured ? env.VAPID_PUBLIC_KEY : null,
  }
}

export const updateSettings = async (req, data) => {
  await prisma.notificationSettings.upsert({ where: { userId: req.user.id }, create: { ...data, userId: req.user.id }, update: data })
  return getSettings(req)
}

/** Remembers this browser for the signed-in member (taking it over from whoever used it before). */
export const subscribe = async (req, { endpoint, keys }) => {
  if (!isPushConfigured) throw new ApiError(503, 'Browser notifications aren’t set up on this server yet')
  const data = { userId: req.user.id, p256dh: keys.p256dh, auth: keys.auth }
  await prisma.pushSubscription.upsert({ where: { endpoint }, create: { ...data, endpoint }, update: data })
  const old = await prisma.pushSubscription.findMany({ where: { userId: req.user.id }, orderBy: { updatedAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } })
  if (old.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: old.map((s) => s.id) } } })
}

export const unsubscribe = async (req, { endpoint }) => {
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: req.user.id } })
}

/** Settings → "Send a test". */
export const sendTest = async (req) => {
  const devices = await prisma.pushSubscription.findMany({ where: { userId: req.user.id } })
  const sent = await sendPush(devices, { title: 'Notifications are on', body: 'This is how Zecroo will reach you, even when it’s closed.', href: '/dashboard', tag: 'test' }, { ttl: 60 })
  return { sent }
}
