import prisma from '../libs/prisma.js'
import { isMailConfigured, sendMail } from '../mail/mailer.js'
import { scheduleReminderEmail } from '../mail/templates/schedule.js'
import { scheduleUrl } from '../services/schedule.service.js'
import { MAX_REMINDER_MINUTES } from '../validations/schedule.validation.js'
import { occurrenceStarts } from '../utils/recurrence.js'
import { recordError } from '../services/systemError.service.js'

// Sends schedule reminder emails.
//
// Every minute it looks for reminders whose time ("occurrence start − N minutes") fell in the last
// GRACE minutes and emails them. Each send is first recorded in EventReminderLog under a unique key
// (event, occurrence, minutes), so a reminder goes out once even with several servers running or
// after a restart. Reminders missed for longer than GRACE (server was down) are skipped rather
// than sent late.

const TICK_MS = 60 * 1000
const GRACE_MS = 15 * 60 * 1000
const LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
const CLEANUP_EVERY_TICKS = 60

export const runEventReminders = async (now = new Date()) => {
  const windowStart = new Date(now.getTime() - GRACE_MS)
  const horizon = new Date(now.getTime() + MAX_REMINDER_MINUTES * 60 * 1000 + TICK_MS)

  const events = await prisma.calendarEvent.findMany({
    where: {
      completedAt: null,
      reminders: { isEmpty: false },
      createdBy: { isActive: true },
      startsAt: { lte: horizon },
      OR: [
        { recurrence: 'none', startsAt: { gt: windowStart } },
        { recurrence: { not: 'none' }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gt: windowStart } }] },
      ],
    },
    include: { createdBy: { select: { name: true, email: true } }, organization: { select: { name: true } } },
  })

  let sent = 0
  for (const event of events) {
    if (!event.createdBy) continue
    const duration = event.endsAt.getTime() - event.startsAt.getTime()
    const starts = occurrenceStarts(event, windowStart, horizon).filter((s) => s > windowStart)

    for (const start of starts) {
      for (const minutes of event.reminders) {
        const fireAt = start.getTime() - minutes * 60 * 1000
        if (fireAt > now.getTime() || fireAt <= windowStart.getTime()) continue
        // The reminder time had already passed when the event was added or last changed.
        if (fireAt < event.updatedAt.getTime() - TICK_MS) continue

        const key = { eventId: event.id, occurrenceStart: start, minutesBefore: minutes }
        try {
          await prisma.eventReminderLog.create({ data: key })
        } catch (err) {
          if (err.code === 'P2002') continue // already sent (or being sent by another server)
          throw err
        }

        const ok = await sendMail({
          to: event.createdBy.email,
          ...scheduleReminderEmail({
            organizationName: event.organization.name,
            userName: event.createdBy.name,
            event,
            start,
            end: new Date(start.getTime() + duration),
            url: scheduleUrl(),
          }),
        })
        if (ok) sent += 1
        // SMTP failed: forget it so the next tick tries again (while still inside the grace window).
        // Without SMTP at all (development) the email was printed to the console; don't repeat it.
        else if (isMailConfigured) await prisma.eventReminderLog.deleteMany({ where: key }).catch(() => {})
      }
    }
  }
  return sent
}

/** Starts the minute ticker. Returns a function that stops it. */
export const startEventReminderJob = () => {
  let running = false
  let ticks = 0

  const tick = async () => {
    if (running) return // the previous run is still going
    running = true
    try {
      const sent = await runEventReminders()
      if (sent) console.log(`[reminders] sent ${sent} schedule reminder${sent === 1 ? '' : 's'}`)
      ticks += 1
      if (ticks % CLEANUP_EVERY_TICKS === 0) {
        await prisma.eventReminderLog.deleteMany({ where: { sentAt: { lt: new Date(Date.now() - LOG_RETENTION_MS) } } })
      }
    } catch (err) {
      console.error('[reminders] run failed:', err.message)
      recordError('job', 'schedule reminders', err)
    } finally {
      running = false
    }
  }

  // Line ticks up with the start of each minute so "at 10:00" reminders go out at 10:00, not 10:00:59.
  let interval = null
  const first = setTimeout(() => {
    tick()
    interval = setInterval(tick, TICK_MS)
  }, TICK_MS - (Date.now() % TICK_MS) + 500)

  return () => {
    clearTimeout(first)
    if (interval) clearInterval(interval)
  }
}
