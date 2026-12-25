import { randomUUID } from 'node:crypto'
import env from '../config/env.js'
import redis, { isRedisReady } from '../libs/redis.js'

// Live events for Zecroo Meet, over Server-Sent Events: one stream per person in a meeting (members
// and guests alike; a guest has no account, so the stream is opened with the visit's id and secret).
//
// The browsers connect to each other directly (WebRTC); this only relays what they need to find
// each other (offers, answers, ICE candidates) plus the room's events: who joined or left, mute
// states, chat, captions, the lobby, recording and transcription on/off.
//
// send(meetingId, audience, event) reaches, on every server (Redis pub/sub when it's up):
//   'all'        everyone let into the meeting
//   'staff'      the organization's people let in (they run the lobby)
//   [ids]        these visits only (participant ids), let in or not

const EVENTS = `${env.CACHE_PREFIX}meet:events`
const HEARTBEAT_MS = 20_000
const GONE_GRACE_MS = 12_000 // a reload or a brief network drop shouldn't end someone's visit

const instanceId = randomUUID()
const streams = new Map() // participantId -> { meetingId, role, admitted, res }
const goneTimers = new Map()
let onGone = () => {}

/** What to do when a visit's stream is gone for good (set by meet.service.js). */
export const setGoneHandler = (fn) => {
  onGone = fn
}

const write = (res, event) => {
  try {
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  } catch {
    // closed; the close handler cleans up
  }
}

const matches = (entry, id, audience) => {
  if (Array.isArray(audience)) return audience.includes(id)
  if (!entry.admitted) return false
  return audience === 'all' || (audience === 'staff' && entry.role !== 'guest')
}

const deliverLocal = (meetingId, audience, event) => {
  for (const [id, entry] of streams) {
    if (entry.meetingId !== meetingId || !matches(entry, id, audience)) continue
    // An admission reaches this server through the event itself.
    if (event.type === 'admitted' && Array.isArray(audience)) entry.admitted = true
    write(entry.res, event)
  }
}

let subscriber = null
const ensureSubscriber = () => {
  if (!redis || subscriber) return
  subscriber = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true, maxRetriesPerRequest: null })
  subscriber.on('error', () => {})
  subscriber.subscribe(EVENTS).catch(() => {})
  subscriber.on('message', (_c, raw) => {
    try {
      const { from, meetingId, audience, event } = JSON.parse(raw)
      if (from !== instanceId) deliverLocal(meetingId, audience, event)
    } catch {
      // ignore
    }
  })
}

export const send = (meetingId, audience, event) => {
  deliverLocal(meetingId, audience, event)
  if (isRedisReady()) redis.publish(EVENTS, JSON.stringify({ from: instanceId, meetingId, audience, event })).catch(() => {})
}

/** Marks a visit as let in on this server (the event does the same on the others). */
export const markAdmitted = (participantId) => {
  const entry = streams.get(participantId)
  if (entry) entry.admitted = true
}

/** Ends a visit's stream (removed from the meeting, or the meeting ended). */
export const closeVisit = (participantId) => {
  const entry = streams.get(participantId)
  if (!entry) return
  streams.delete(participantId)
  entry.res.end()
}

let heartbeat = null
const ensureHeartbeat = () => {
  if (heartbeat) return
  heartbeat = setInterval(() => {
    for (const { res } of streams.values()) {
      try {
        res.write(': ping\n\n')
      } catch {
        // closed
      }
    }
  }, HEARTBEAT_MS)
  heartbeat.unref()
}

/** Opens the stream for a visit that was already checked (meet.service.js). */
export const openStream = (req, res, participant) => {
  ensureSubscriber()
  ensureHeartbeat()
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 2000\n\n')

  // A second tab for the same visit replaces the first.
  const previous = streams.get(participant.id)
  if (previous && previous.res !== res) previous.res.end()
  clearTimeout(goneTimers.get(participant.id))
  goneTimers.delete(participant.id)
  streams.set(participant.id, { meetingId: participant.meetingId, role: participant.role, admitted: !!participant.admittedAt, res })
  write(res, { type: 'connected' })

  req.on('close', () => {
    const entry = streams.get(participant.id)
    if (entry?.res !== res) return // replaced by a newer stream
    streams.delete(participant.id)
    goneTimers.set(
      participant.id,
      setTimeout(() => {
        goneTimers.delete(participant.id)
        if (!streams.has(participant.id)) onGone(participant.id)
      }, GONE_GRACE_MS),
    )
  })
}

/** Whether this server holds a live stream for the visit. */
export const isConnectedHere = (participantId) => streams.has(participantId)

export const closeAllMeetStreams = () => {
  clearInterval(heartbeat)
  for (const { res } of streams.values()) res.end()
  streams.clear()
  subscriber?.disconnect()
}
