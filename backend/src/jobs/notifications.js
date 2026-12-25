import prisma from '../libs/prisma.js'
import { describeWhen } from '../mail/templates/schedule.js'
import { holidayOn } from '../services/holiday.service.js'
import { meetingKey, meetingUrl } from '../services/meet.service.js'
import { membersWith, notify } from '../services/notification.service.js'
import { weeklyOffOf } from '../services/payroll.service.js'
import { isWorkingDay } from '../services/payrollCalc.js'
import { occurrenceStarts, zonedParts } from '../utils/recurrence.js'
import { MAX_REMINDER_MINUTES } from '../validations/schedule.validation.js'
import { recordError } from '../services/systemError.service.js'

// Time-based notifications, checked every minute:
//   - Zecroo meetings: 10 minutes before and at the start (host and invited members);
//   - Scheduling events: at the reminders chosen (10 minutes before if none), and at the start;
//   - CRM follow-ups: when they're due;
//   - a morning summary of what's pending (09:30 in the member's time zone, on their working days).
// Every one carries a dedupeKey, so it goes out once even with several servers or restarts. Ones
// missed for longer than GRACE (server was down) are skipped rather than sent late.

const MINUTE = 60 * 1000
const GRACE_MS = 5 * MINUTE
const DEFAULT_LEAD = 10 // minutes
const SUMMARY_FROM = 9 * 60 + 30 // 09:30
const SUMMARY_TO = 10 * 60
const DEFAULT_ZONE = 'Asia/Kolkata'
const KEEP_MS = 60 * 24 * 60 * MINUTE
const CLEANUP_EVERY_TICKS = 60
const REMINDER_TTL = 10 * 60 // a reminder isn't worth showing much later

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "Starts in 10 minutes" / "Starting now" */
const startsLabel = (start, now, deadline = false) => {
  const minutes = Math.round((start.getTime() - now.getTime()) / MINUTE)
  if (minutes <= 0) return deadline ? 'Due now' : 'Starting now'
  const left =
    minutes < 60 ? plural(minutes, 'minute') : minutes < 1440 ? plural(Math.round(minutes / 60), 'hour') : plural(Math.round(minutes / 1440), 'day')
  return `${deadline ? 'Due' : 'Starts'} in ${left}`
}

/** Whether "minutes before start" fell in the last GRACE, and after the thing was set up. */
const isDue = (start, minutes, now, since) => {
  const at = start.getTime() - minutes * MINUTE
  return at <= now.getTime() && at > now.getTime() - GRACE_MS && at >= since.getTime() - MINUTE
}

const runMeetings = async (now) => {
  const meetings = await prisma.meeting.findMany({
    where: {
      status: { in: ['scheduled', 'live'] },
      scheduledStart: { gt: new Date(now.getTime() - GRACE_MS), lte: new Date(now.getTime() + DEFAULT_LEAD * MINUTE) },
    },
    include: {
      invitees: { where: { userId: { not: null } }, select: { userId: true } },
      participants: { where: { userId: { not: null }, joinedAt: { not: null }, leftAt: null }, select: { userId: true } },
    },
  })
  for (const m of meetings) {
    const here = new Set(m.participants.map((p) => p.userId))
    const people = [m.hostId, ...m.invitees.map((i) => i.userId)].filter((id) => !here.has(id))
    for (const minutes of [DEFAULT_LEAD, 0]) {
      if (!isDue(m.scheduledStart, minutes, now, m.createdAt)) continue
      await notify(m.organizationId, people, {
        kind: 'meeting',
        title: m.title,
        body: `${startsLabel(m.scheduledStart, now)} · click to join`,
        href: `/m/${m.code}`,
        tag: `meet:${m.code}`,
        dedupeKey: meetingKey(m, minutes),
        ttl: REMINDER_TTL,
      })
    }
  }
}

const runEvents = async (now) => {
  const windowStart = new Date(now.getTime() - GRACE_MS)
  const events = await prisma.calendarEvent.findMany({
    where: {
      completedAt: null,
      createdBy: { isActive: true },
      AND: [
        {
          OR: [
            { startsAt: { lte: new Date(now.getTime() + DEFAULT_LEAD * MINUTE) } },
            { reminders: { isEmpty: false }, startsAt: { lte: new Date(now.getTime() + MAX_REMINDER_MINUTES * MINUTE) } },
          ],
        },
        {
          OR: [
            { recurrence: 'none', startsAt: { gt: windowStart } },
            { recurrence: { not: 'none' }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gt: windowStart } }] },
          ],
        },
      ],
    },
  })
  const meetPrefix = meetingUrl('')
  for (const event of events) {
    const code = event.meetingUrl?.startsWith(meetPrefix) ? event.meetingUrl.slice(meetPrefix.length) : null
    // All-day items have no moment to start at, and a Zecroo meeting's start is handled above.
    const lead = event.reminders.length ? event.reminders : event.allDay ? [] : [DEFAULT_LEAD]
    const minutesList = [...new Set([...lead, ...(event.allDay || code ? [] : [0])])]
    if (!minutesList.length) continue

    const horizon = new Date(now.getTime() + Math.max(...minutesList) * MINUTE + 1)
    const duration = event.endsAt.getTime() - event.startsAt.getTime()
    for (const start of occurrenceStarts(event, windowStart, horizon)) {
      for (const minutes of minutesList) {
        if (!isDue(start, minutes, now, event.updatedAt)) continue
        const deadline = event.type === 'deadline'
        const when = event.allDay ? describeWhen(event, start, new Date(start.getTime() + duration)) : startsLabel(start, now, deadline)
        await notify(event.organizationId, [event.createdById], {
          kind: code ? 'meeting' : 'schedule',
          title: event.title,
          body: [when, code ? 'click to join' : event.location].filter(Boolean).join(' · '),
          href: code ? `/m/${code}` : '/dashboard/scheduling',
          tag: code ? `meet:${code}` : `event:${event.id}`,
          dedupeKey: code ? meetingKey({ code, scheduledStart: start }, minutes) : `event:${event.id}:${start.toISOString()}:${minutes}`,
          ttl: REMINDER_TTL,
        })
      }
    }
  }
}

const runFollowUps = async (now) => {
  const due = await prisma.crmActivity.findMany({
    where: { doneAt: null, assigneeId: { not: null }, dueAt: { gt: new Date(now.getTime() - GRACE_MS), lte: now } },
    include: { client: { select: { name: true } }, deal: { select: { title: true } } },
  })
  if (!due.length) return
  // A scheduled meeting is also a follow-up in the CRM; it has its own reminders.
  const meetings = await prisma.meeting.findMany({ where: { crmActivityId: { in: due.map((a) => a.id) } }, select: { crmActivityId: true } })
  const isMeeting = new Set(meetings.map((m) => m.crmActivityId))
  for (const a of due) {
    if (isMeeting.has(a.id)) continue
    const about = a.client?.name ?? a.deal?.title
    await notify(a.organizationId, [a.assigneeId], {
      kind: 'task',
      title: `Follow-up due: ${a.subject}`,
      body: about ? `With ${about}` : 'Due now',
      href: '/dashboard/crm',
      dedupeKey: `followup:${a.id}:${a.dueAt.toISOString()}`,
    })
  }
}

const countBy = (rows, key) => new Map(rows.map((r) => [r[key], r._count._all]))

const runSummaries = async (now) => {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, organizationId: true, notificationSettings: { select: { timeZone: true } } },
  })
  // Whose morning it is, by local date.
  const byDate = new Map()
  for (const u of users) {
    const p = zonedParts(now, u.notificationSettings?.timeZone ?? DEFAULT_ZONE)
    const minutes = p.hour * 60 + p.minute
    if (minutes < SUMMARY_FROM || minutes >= SUMMARY_TO) continue
    const iso = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
    if (!byDate.has(iso)) byDate.set(iso, [])
    byDate.get(iso).push(u)
  }

  for (const [iso, everyone] of byDate) {
    const today = new Date(`${iso}T00:00:00Z`)
    const dedupeKey = `summary:${iso}`
    const done = new Set(
      (await prisma.notification.findMany({ where: { dedupeKey, userId: { in: everyone.map((u) => u.id) } }, select: { userId: true } })).map((n) => n.userId),
    )
    const people = everyone.filter((u) => !done.has(u.id))
    if (!people.length) continue
    const ids = { in: people.map((u) => u.id) }
    const orgIds = [...new Set(people.map((u) => u.organizationId))]
    const [tasks, deadlines, followUps, checklist, leaves] = await Promise.all([
      prisma.task.groupBy({ by: ['assigneeId'], where: { assigneeId: ids, status: { not: 'done' }, dueDate: { lte: today } }, _count: { _all: true } }),
      prisma.calendarEvent.groupBy({
        by: ['createdById'],
        where: { createdById: ids, type: { in: ['deadline', 'work'] }, recurrence: 'none', completedAt: null, endsAt: { lt: now, gte: new Date(now.getTime() - 30 * 1440 * MINUTE) } },
        _count: { _all: true },
      }),
      prisma.crmActivity.groupBy({ by: ['assigneeId'], where: { assigneeId: ids, doneAt: null, dueAt: { lt: now } }, _count: { _all: true } }),
      prisma.hrChecklistTask.groupBy({
        by: ['assigneeId'],
        where: { assigneeId: ids, doneAt: null, dueDate: { lte: today }, checklist: { completedAt: null } },
        _count: { _all: true },
      }),
      prisma.leaveRequest.findMany({ where: { organizationId: { in: orgIds }, status: 'pending' }, select: { organizationId: true, userId: true } }),
    ])
    const counts = [
      [countBy(tasks, 'assigneeId'), (n) => plural(n, 'open task')],
      [countBy(deadlines, 'createdById'), (n) => plural(n, 'overdue item') + ' in your schedule'],
      [countBy(followUps, 'assigneeId'), (n) => plural(n, 'overdue follow-up')],
      [countBy(checklist, 'assigneeId'), (n) => plural(n, 'checklist item')],
    ]
    const approvers = new Map()
    for (const id of new Set(leaves.map((l) => l.organizationId))) approvers.set(id, new Set(await membersWith(id, 'leaves.approve')))

    const holidays = new Map(await Promise.all(orgIds.map(async (id) => [id, await holidayOn(id, iso)])))

    for (const u of people) {
      if (holidays.get(u.organizationId)) continue
      const parts = counts.map(([map, label]) => [map.get(u.id) ?? 0, label])
      if (approvers.get(u.organizationId)?.has(u.id)) {
        parts.push([leaves.filter((l) => l.organizationId === u.organizationId && l.userId !== u.id).length, (n) => plural(n, 'leave request') + ' to decide'])
      }
      const open = parts.filter(([n]) => n > 0)
      if (!open.length) continue
      if (!isWorkingDay({ iso, weekday: today.getUTCDay() }, await weeklyOffOf(u.organizationId, u.id))) continue
      const total = open.reduce((sum, [n]) => sum + n, 0)
      await notify(u.organizationId, [u.id], {
        kind: 'summary',
        title: `${plural(total, 'thing')} pending today`,
        body: open.map(([n, label]) => label(n)).join(' · '),
        href: '/dashboard',
        dedupeKey,
        ttl: 4 * 60 * 60,
      })
    }
  }
}

/** One pass; each part runs even if another fails. */
export const runNotifications = async (now = new Date()) => {
  for (const [name, run] of [
    ['meetings', runMeetings],
    ['events', runEvents],
    ['follow-ups', runFollowUps],
    ['summaries', runSummaries],
  ]) {
    try {
      await run(now)
    } catch (err) {
      console.error(`[notifications] ${name} failed:`, err.message)
      recordError('job', `notifications: ${name}`, err)
    }
  }
}

/** Starts the minute ticker. Returns a function that stops it. */
export const startNotificationJob = () => {
  let running = false
  let ticks = 0
  const tick = async () => {
    if (running) return
    running = true
    try {
      await runNotifications()
      ticks += 1
      if (ticks % CLEANUP_EVERY_TICKS === 0) {
        await prisma.notification.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } } })
      }
    } catch (err) {
      console.error('[notifications] run failed:', err.message)
      recordError('job', 'notifications', err)
    } finally {
      running = false
    }
  }
  // Ticks line up with the start of each minute, so "starting now" arrives on time.
  let interval = null
  const first = setTimeout(() => {
    tick()
    interval = setInterval(tick, MINUTE)
  }, MINUTE - (Date.now() % MINUTE) + 500)
  return () => {
    clearTimeout(first)
    if (interval) clearInterval(interval)
  }
}
