// Deletes every cache key this app owns (keys under CACHE_PREFIX). Safe to run any time:
// the cache refills from the database on the next requests.
// Usage: npm run cache:clear
import Redis from 'ioredis'
import env from '../src/config/env.js'

if (!env.REDIS_URL) {
  console.log('REDIS_URL not set: nothing to clear.')
  process.exit(0)
}

const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 })
let deleted = 0
const stream = redis.scanStream({ match: `${env.CACHE_PREFIX}*`, count: 200 })
for await (const batch of stream) {
  if (batch.length) deleted += await redis.unlink(...batch)
}
console.log(`Cleared ${deleted} cache key(s) under "${env.CACHE_PREFIX}".`)
await redis.quit()
