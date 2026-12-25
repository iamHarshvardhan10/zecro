import { createHash } from 'node:crypto'
import * as webpush from 'web-push'
import env from '../config/env.js'
import prisma from './prisma.js'

// Web Push: hands a notification to the browser maker's push service (Google, Mozilla, Microsoft,
// Apple), which delivers it to the member's browser even when no Zecroo tab is open. The payload is
// encrypted for that browser, so the push service can't read it. The VAPID keys identify this server.

export const isPushConfigured = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)
if (isPushConfigured) webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)

// The endpoint comes from the browser and this server calls it, so only real push services are
// accepted (otherwise it could be pointed at an internal address).
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge on Android, Brave, Opera
  /^jmt17\.google\.com$/, // Chrome (newer address)
  /\.push\.services\.mozilla\.com$/, // Firefox
  /\.notify\.windows\.com$/, // Edge
  /\.push\.apple\.com$/, // Safari
]
export const isPushEndpoint = (value) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.some((h) => h.test(url.hostname))
  } catch {
    return false
  }
}

/** Sends to these subscriptions; returns how many the push services accepted. Never throws. */
export const sendPush = async (subscriptions, payload, { ttl = 24 * 60 * 60 } = {}) => {
  if (!isPushConfigured || !subscriptions.length) return 0
  const body = JSON.stringify(payload)
  const options = {
    TTL: ttl,
    urgency: 'high',
    timeout: 10_000,
    // While a device is offline only the latest notification with the same tag is kept for it.
    ...(payload.tag ? { topic: createHash('sha256').update(payload.tag).digest('base64url').slice(0, 32) } : {}),
  }
  const results = await Promise.all(
    subscriptions.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, options)
        return true
      } catch (err) {
        // Gone: the member blocked notifications, cleared the browser or signed out.
        if (err.statusCode === 404 || err.statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: s.id } }).catch(() => {})
        } else {
          console.error('[push] send failed:', err.statusCode ?? '', err.message)
        }
        return false
      }
    }),
  )
  return results.filter(Boolean).length
}
