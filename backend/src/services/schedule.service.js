import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { describeWhen, scheduleChangeEmail } from '../mail/templates/schedule.js'
import ApiError from '../utils/ApiError.js'
import { buildIcs } from '../utils/ics.js'
import { occurrences } from '../utils/recurrence.js'

// Personal scheduling.
//
// Every member (any role) keeps their own schedule: meetings, blocks of work, deadlines, calls,
// site visits and personal items. Events are private: only the member who created them sees them.
//
// Emails, all to the member themselves:
//   - when they add, change or delete an event (if "Email me a calendar invite" is on), with an
//     .ics invite so it lands in Google Calendar / Outlook / Apple Calendar too;
//   - reminders before each occurrence at the times they chose (sent by src/jobs/eventReminders.js).
//
// Deadlines and work blocks can be marked done; an unfinished one that has passed is overdue.

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_EVENT_MS = 31 * DAY_MS // longest event the validator allows
const CONFLICT_SPAN_MS = 60 * DAY_MS // how far ahead a repeating event is checked for clashes
const COMPLETABLE = new Set(['deadline', 'work'])

export const scheduleUrl = () => `${env.CLIENT_URL}/dashboard/scheduling`

const own = (req) => ({ organizationId: req.orgId, createdById: req.user.id })

// ---------- Reading ----------

/** Events of the member that may have an occurrence overlapping [from, to). */
const candidates = (where, from, to) =>
  prisma.calendarEvent.findMany({
    where: {
      ...where,
      startsAt: { lt: to },
      OR: [
        { recurrence: 'none', endsAt: { gte: from } },
        {
          recurrence: { not: 'none' },
          OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: new Date(from.getTime() - MAX_EVENT_MS) } }],
        },
      ],
    },
  })

const isOverdue = (event, end, now = Date.now()) =>
  COMPLETABLE.has(event.type) && !event.completedAt && event.recurrence === 'none' && end.getTime() < now

/** One occurrence as the frontend sees it. `series` holds the stored times, for editing. */
const serialize = (event, start = event.startsAt, end = event.endsAt) => ({
  id: event.id,
  occurrenceId: `${event.id}:${start.toISOString()}`,
  title: event.title,
  type: event.type,
  description: event.description,
  location: event.location,
  meetingUrl: event.meetingUrl,
  startsAt: start,
  endsAt: end,
  allDay: event.allDay,
  timeZone: event.timeZone,
  reminders: event.reminders,
  recurrence: event.recurrence,
  recurrenceUntil: event.recurrenceUntil,
  sendInvite: event.sendInvite,
  completedAt: event.completedAt,
  canComplete: COMPLETABLE.has(event.type),
  isOverdue: isOverdue(event, end),
  series: { startsAt: event.startsAt, endsAt: event.endsAt },
})

const expand = (events, from, to) =>
  events
    .flatMap((e) => occurrences(e, from, to).map(({ start, end }) => serialize(e, start, end)))
    .sort((a, b) => a.startsAt - b.startsAt || a.endsAt - b.endsAt)

/** The member's occurrences in [from, to). */
export const list = async (req, { from, to }) => expand(await candidates(own(req), from, to), from, to)

/**
 * What's next for the overview: the next `limit` occurrences in the coming `days` that are not
 * finished, plus deadlines and work blocks that have passed without being marked done.
 */
export const upcoming = async (req, { limit, days }) => {
  const now = new Date()
  const to = new Date(now.getTime() + days * DAY_MS)
  const [events, overdue] = await Promise.all([
    candidates(own(req), now, to),
    prisma.calendarEvent.findMany({
      where: {
        ...own(req),
        type: { in: [...COMPLETABLE] },
        recurrence: 'none',
        completedAt: null,
        endsAt: { lt: now, gte: new Date(now.getTime() - 30 * DAY_MS) },
      },
      orderBy: { endsAt: 'desc' },
      take: 10,
    }),
  ])
  const next = expand(
    events.filter((e) => !e.completedAt),
    now,
    to,
  ).slice(0, limit)
  return { upcoming: next, overdue: overdue.map((e) => serialize(e)) }
}

const findOwn = async (req, id) => {
  const event = await prisma.calendarEvent.findFirst({ where: { id, ...own(req) } })
  if (!event) throw new ApiError(404, 'Event not found')
  return event
}

export const get = async (req, id) => serialize(await findOwn(req, id))

// ---------- Clashes ----------

// Deadlines (a moment) and all-day items don't block time, so they never clash.
const blocksTime = (e) => e.type !== 'deadline' && !e.allDay

/** Up to 3 of the member's other events that overlap the given one (a warning, not an error). */
const findConflicts = async (req, draft, exceptId = null) => {
  if (!blocksTime(draft)) return []
  const from = draft.startsAt
  const to =
    draft.recurrence === 'none'
      ? draft.endsAt
      : new Date(Math.min(from.getTime() + CONFLICT_SPAN_MS, (draft.recurrenceUntil?.getTime() ?? Infinity) + MAX_EVENT_MS))

  const mine = occurrences(draft, from, to)
  if (!mine.length) return []
  const others = (await candidates({ ...own(req), ...(exceptId ? { id: { not: exceptId } } : {}) }, from, to)).filter(blocksTime)

  const clashes = []
  for (const other of others) {
    const hit = occurrences(other, from, to).find((o) => mine.some((m) => m.start < o.end && o.start < m.end))
    if (hit) clashes.push({ id: other.id, title: other.title, type: other.type, startsAt: hit.start, endsAt: hit.end, when: describeWhen(other, hit.start, hit.end) })
  }
  return clashes.sort((a, b) => a.startsAt - b.startsAt).slice(0, 3)
}

// ---------- Emails ----------

const sendChangeEmail = (req, event, kind) =>
  sendMail({
    to: req.user.email,
    ...scheduleChangeEmail({ kind, organizationName: req.org.name, userName: req.user.name, event, url: scheduleUrl() }),
    icalEvent: {
      method: kind === 'cancelled' ? 'CANCEL' : 'PUBLISH',
      filename: kind === 'cancelled' ? 'cancel.ics' : 'invite.ics',
      content: buildIcs(event, {
        method: kind === 'cancelled' ? 'CANCEL' : 'PUBLISH',
        organizerEmail: req.user.email,
        attendeeEmail: req.user.email,
        url: scheduleUrl(),
      }),
    },
  })

// Fields that change what the invite says; editing only reminders or the invite setting isn't news.
const INVITE_FIELDS = ['title', 'type', 'description', 'location', 'meetingUrl', 'allDay', 'timeZone', 'recurrence']
const INVITE_TIMES = ['startsAt', 'endsAt', 'recurrenceUntil']
const inviteChanged = (before, after) =>
  INVITE_FIELDS.some((k) => (before[k] ?? null) !== (after[k] ?? null)) ||
  INVITE_TIMES.some((k) => (before[k]?.getTime() ?? null) !== (after[k]?.getTime() ?? null))

// ---------- Writing ----------

const toData = (input) => ({
  title: input.title,
  type: input.type,
  description: input.description ?? null,
  location: input.location ?? null,
  meetingUrl: input.meetingUrl ?? null,
  startsAt: input.startsAt,
  endsAt: input.endsAt,
  allDay: input.allDay,
  timeZone: input.timeZone,
  reminders: input.reminders,
  recurrence: input.recurrence,
  recurrenceUntil: input.recurrenceUntil,
  sendInvite: input.sendInvite,
})

export const create = async (req, input) => {
  const data = toData(input)
  const conflicts = await findConflicts(req, data)
  const event = await prisma.calendarEvent.create({ data: { ...data, ...own(req) } })
  const emailed = event.sendInvite ? await sendChangeEmail(req, event, 'created') : false
  return { event: serialize(event), conflicts, emailed }
}

export const update = async (req, id, input) => {
  const before = await findOwn(req, id)
  const data = toData(input)
  const conflicts = await findConflicts(req, data, id)
  const notify = data.sendInvite && inviteChanged(before, data)

  // A finished deadline/work block that moves to a later time is open again.
  const reopened = before.completedAt && COMPLETABLE.has(data.type) && data.endsAt > before.endsAt && data.endsAt > new Date()
  const event = await prisma.calendarEvent.update({
    where: { id },
    data: {
      ...data,
      ...(notify ? { sequence: { increment: 1 } } : {}),
      ...(reopened || !COMPLETABLE.has(data.type) ? { completedAt: null } : {}),
    },
  })
  const emailed = notify ? await sendChangeEmail(req, event, 'updated') : false
  return { event: serialize(event), conflicts, emailed }
}

export const complete = async (req, id, completed) => {
  const event = await findOwn(req, id)
  if (!COMPLETABLE.has(event.type)) throw new ApiError(400, 'Only deadlines and work blocks can be marked done')
  if (event.recurrence !== 'none') throw new ApiError(400, 'A repeating event cannot be marked done; end the repeat or delete it')
  const updated = await prisma.calendarEvent.update({ where: { id }, data: { completedAt: completed ? new Date() : null } })
  return serialize(updated)
}

/** Deletes an event (every occurrence). Emails a cancel invite if invites were on, or if asked. */
export const remove = async (req, id, notify) => {
  const event = await findOwn(req, id)
  await prisma.calendarEvent.delete({ where: { id } })
  const shouldEmail = notify ?? event.sendInvite
  const emailed = shouldEmail ? await sendChangeEmail(req, { ...event, sequence: event.sequence + 1 }, 'cancelled') : false
  return { emailed }
}
