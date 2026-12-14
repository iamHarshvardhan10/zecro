import Redis from 'ioredis'
import env from '../config/env.js'

// Shared Redis client used only as a cache. It is optional: with no REDIS_URL the
// app reads straight from Postgres. Commands fail fast while Redis is down
// (no offline queue, one retry), so a cache outage slows requests instead of hanging them.
const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      retryStrategy: (times) => Math.min(times * 500, 10_000), // keep reconnecting in the background
    })
  : null

let lastError = null // null while healthy
if (redis) {
  redis.on('ready', () => {
    if (lastError !== null) console.log('Redis reconnected')
    lastError = null
  })
  redis.on('error', (err) => {
    // Connection errors can have an empty message (e.g. ECONNREFUSED as an AggregateError).
    const reason = err.code || err.message || err.name
    // Log once per outage, not on every reconnect attempt.
    if (lastError !== reason) console.error('Redis error:', reason)
    lastError = reason
  })
}

export const isRedisReady = () => redis?.status === 'ready'

export const redisStatus = () => (!redis ? 'disabled' : isRedisReady() ? 'up' : 'down')

export const connectRedis = async () => {
  if (!redis) return false
  try {
    await redis.connect()
    return true
  } catch (err) {
    return false
  }
}

export const disconnectRedis = async () => {
  if (redis && redis.status !== 'end') await redis.quit().catch(() => redis.disconnect())
}

export default redis
