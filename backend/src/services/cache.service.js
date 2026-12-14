import redis, { isRedisReady } from '../libs/redis.js'
import env from '../config/env.js'

// Read-through cache over Redis. Every helper is a no-op when Redis is disabled or
// down, so callers always fall back to the database and never fail because of the cache.
//
// Writes delete the affected keys right after the database write; the TTLs are only
// a safety net, which is why the ones guarding permissions are short.

export const TTL = {
  AUTH: 5 * 60, // user + role, and organization + plan, read on every authenticated request
  LIST: 60, // per-organization lists (members, roles, invitations, seat usage)
  PLANS: 60 * 60, // plans change only through the seed script
}

const p = env.CACHE_PREFIX
export const keys = {
  authUser: (userId) => `${p}auth:user:${userId}`,
  org: (orgId) => `${p}org:${orgId}`,
  members: (orgId) => `${p}org:${orgId}:members`,
  roles: (orgId) => `${p}org:${orgId}:roles`,
  invitations: (orgId) => `${p}org:${orgId}:invitations`,
  seatUsage: (orgId) => `${p}org:${orgId}:seat-usage`,
  team: (orgId) => `${p}org:${orgId}:team`,
  plans: () => `${p}plans:active`,
}

// JSON turns Dates into strings; turn them back so cached rows behave like Prisma rows
// (e.g. `invitation.expiresAt < new Date()`).
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const revive = (_key, value) => (typeof value === 'string' && ISO_DATE.test(value) ? new Date(value) : value)

const ready = () => redis && isRedisReady()

export const getCached = async (key) => {
  if (!ready()) return null
  try {
    const raw = await redis.get(key)
    return raw == null ? null : JSON.parse(raw, revive)
  } catch {
    return null
  }
}

export const setCached = async (key, value, ttlSeconds) => {
  if (!ready() || value === undefined) return
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
  } catch {
    // ignore: the next read simply misses
  }
}

export const invalidate = async (...keyList) => {
  const list = keyList.flat().filter(Boolean)
  if (!list.length || !ready()) return
  try {
    await redis.del(...list)
  } catch (err) {
    console.error('[cache] invalidation failed:', err.message)
  }
}

// Returns the cached value, or runs `load`, caches its result and returns it.
export const remember = async (key, ttlSeconds, load) => {
  const hit = await getCached(key)
  if (hit !== null) return hit
  const value = await load()
  await setCached(key, value, ttlSeconds)
  return value
}

// ---------- Invalidation helpers used by the services ----------

// Every per-organization list. Writes are rare next to reads, so clearing all of them
// on any membership/role/invitation change keeps the rules simple and always correct.
export const invalidateOrgLists = (orgId) =>
  invalidate(keys.members(orgId), keys.roles(orgId), keys.invitations(orgId), keys.seatUsage(orgId), keys.team(orgId))

export const invalidateAuthUsers = (userIds) => invalidate(userIds.map(keys.authUser))

export const invalidateOrg = (orgId) => invalidate(keys.org(orgId), keys.seatUsage(orgId))
