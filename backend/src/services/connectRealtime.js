import { randomUUID } from 'node:crypto'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import redis, { isRedisReady } from '../libs/redis.js'

// Live updates for Zecroo Connect, over Server-Sent Events.
//
// Each open Connect tab keeps one GET /api/connect/events stream. Events are addressed to users:
// publish(userIds, event) writes to this server's streams for those users and, when Redis is up,
// to Redis pub/sub so the other servers do the same for theirs. Without Redis everything still
// works on a single server.
//
// Presence: a member is online while at least one of their streams is open. Each server refreshes
// a short-lived Redis key per online member (so every server can answer "who is online"); without
// Redis only this server's streams count.

const EVENTS = `${env.CACHE_PREFIX}connect:events`
const ONLINE_KEY = (userId) => `${env.CACHE_PREFIX}connect:online:${userId}`
const ONLINE_TTL = 70 // seconds; refreshed every heartbeat
const HEARTBEAT_MS = 25_000
const OFFLINE_GRACE_MS = 5_000 // a page reload shouldn't flash the member offline

const instanceId = randomUUID()
const streams = new Map() // userId -> Set<res>
const offlineTimers = new Map() // userId -> timeout

// ---------- Delivery ----------

const write = (res, event) => {
  try {
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  } catch {
    // The stream closed under us; its close handler cleans up.
  }
}

const deliverLocal = (userIds, event) => {
  for (const id of userIds) for (const res of streams.get(id) ?? []) write(res, event)
}

let subscriber = null
const ensureSubscriber = () => {
  if (!redis || subscriber) return
  subscriber = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true, maxRetriesPerRequest: null })
  subscriber.on('error', () => {}) // the shared client already logs Redis outages
  subscriber.subscribe(EVENTS).catch(() => {})
  subscriber.on('message', (_channel, raw) => {
    try {
      const { from, userIds, event } = JSON.parse(raw)
      if (from !== instanceId) deliverLocal(userIds, event)
    } catch {
      // ignore malformed messages
    }
  })
}

/** Sends an event to these users, on every server. */
export const publish = (userIds, event) => {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (!ids.length) return
  deliverLocal(ids, event)
  if (isRedisReady()) redis.publish(EVENTS, JSON.stringify({ from: instanceId, userIds: ids, event })).catch(() => {})
}

// ---------- Presence ----------

const markOnline = (userId) => (isRedisReady() ? redis.set(ONLINE_KEY(userId), '1', 'EX', ONLINE_TTL).catch(() => {}) : null)
const markOffline = (userId) => (isRedisReady() ? redis.del(ONLINE_KEY(userId)).catch(() => {}) : null)

/** Which of these users are online right now. */
export const onlineUsers = async (userIds) => {
  const result = new Set(userIds.filter((id) => streams.get(id)?.size))
  if (isRedisReady() && userIds.length) {
    const flags = await redis.mget(userIds.map(ONLINE_KEY)).catch(() => [])
    flags.forEach((v, i) => v && result.add(userIds[i]))
  }
  return result
}

const orgMemberIds = async (organizationId) =>
  (await prisma.user.findMany({ where: { organizationId, isActive: true }, select: { id: true } })).map((u) => u.id)

const announcePresence = async (organizationId, userId, online) => {
  try {
    publish(await orgMemberIds(organizationId), { type: 'presence', userId, online })
  } catch (err) {
    console.error('[connect] presence failed:', err.message)
  }
}

// One heartbeat for the whole server: keeps proxies from closing idle streams and refreshes presence.
let heartbeat = null
const ensureHeartbeat = () => {
  if (heartbeat) return
  heartbeat = setInterval(() => {
    for (const [userId, set] of streams) {
      for (const res of set) {
        try {
          res.write(': ping\n\n')
        } catch {
          // closed
        }
      }
      if (set.size) markOnline(userId)
    }
  }, HEARTBEAT_MS)
  heartbeat.unref()
}

// ---------- Streams ----------

/** GET /api/connect/events: keeps the response open and streams this member's events. */
export const openStream = (req, res) => {
  ensureSubscriber()
  ensureHeartbeat()
  const { id: userId } = req.user

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx: don't buffer
  })
  res.write(`retry: 3000\n\n`)
  write(res, { type: 'ready' })

  const wasOffline = !streams.get(userId)?.size
  if (!streams.has(userId)) streams.set(userId, new Set())
  streams.get(userId).add(res)
  clearTimeout(offlineTimers.get(userId))
  offlineTimers.delete(userId)
  markOnline(userId)
  if (wasOffline) announcePresence(req.orgId, userId, true)

  req.on('close', () => {
    const set = streams.get(userId)
    set?.delete(res)
    if (set?.size) return
    streams.delete(userId)
    offlineTimers.set(
      userId,
      setTimeout(async () => {
        offlineTimers.delete(userId)
        if (streams.get(userId)?.size) return
        await markOffline(userId)
        // Another server may still hold a stream for them.
        if (!(await onlineUsers([userId])).has(userId)) announcePresence(req.orgId, userId, false)
      }, OFFLINE_GRACE_MS),
    )
  })
}

/** Closes every stream (server shutdown), so the process can exit. */
export const closeStreams = () => {
  clearInterval(heartbeat)
  for (const set of streams.values()) for (const res of set) res.end()
  streams.clear()
  subscriber?.disconnect()
}
