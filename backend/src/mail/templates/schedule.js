import env from '../../config/env.js'
import { layout } from './layout.js'

export const EVENT_TYPE_LABELS = {
  meeting: 'Meeting',
  call: 'Call',
  site_visit: 'Site visit',
  deadline: 'Deadline',
  work: 'Work',
  personal: 'Personal',
}

// Same colours as the event types on the calendar (EVENT_TYPE_STYLES in the frontend).
const TONE_OF = { meeting: 'purple', work: 'amber', deadline: 'pink', call: 'blue', site_visit: 'lime', personal: 'slate' }

// Every time is shown in the event's own time zone, with its short name ("IST").
const dateFmt = (d, timeZone) =>
  d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone })
const timeFmt = (d, timeZone, withZone = false) =>
  d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone, ...(withZone ? { timeZoneName: 'short' } : {}) })
const sameLocalDay = (a, b, timeZone) => dateFmt(a, timeZone) === dateFmt(b, timeZone)

/** "Wed, 16 Dec 2026, 10:00 am – 11:00 am IST", "Due Wed, 16 Dec 2026, 5:00 pm IST", "Wed, 16 Dec 2026 (all day)" */
export const describeWhen = (event, start = event.startsAt, end = event.endsAt) => {
  const tz = event.timeZone || 'UTC'
  if (event.allDay) {
    const last = new Date(end.getTime() - 1) // endsAt is the midnight after the last day
    return sameLocalDay(start, last, tz) ? `${dateFmt(start, tz)} (all day)` : `${dateFmt(start, tz)} → ${dateFmt(last, tz)} (all day)`
  }
  if (event.type === 'deadline') return `Due ${dateFmt(start, tz)}, ${timeFmt(start, tz, true)}`
  if (sameLocalDay(start, end, tz)) return `${dateFmt(start, tz)}, ${timeFmt(start, tz)} – ${timeFmt(end, tz, true)}`
  return `${dateFmt(start, tz)}, ${timeFmt(start, tz)} → ${dateFmt(end, tz)}, ${timeFmt(end, tz, true)}`
}

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** "Every week on Wednesday until 31 Dec 2026", or null for a one-off event. */
export const describeRepeat = (event) => {
  if (!event.recurrence || event.recurrence === 'none') return null
  const tz = event.timeZone || 'UTC'
  const weekday = event.startsAt.toLocaleDateString('en-IN', { weekday: 'long', timeZone: tz })
  const dayOfMonth = Number(event.startsAt.toLocaleDateString('en-IN', { day: 'numeric', timeZone: tz }))
  const base = {
    daily: 'Every day',
    weekdays: 'Every weekday (Mon–Fri)',
    weekly: `Every week on ${weekday}`,
    monthly: `Every month on the ${ordinal(dayOfMonth)}`,
  }[event.recurrence]
  return event.recurrenceUntil ? `${base} until ${dateFmt(event.recurrenceUntil, tz)}` : base
}

/** 15 → "15 minutes", 60 → "1 hour", 1440 → "1 day", 0 → "at the start" */
export const describeMinutes = (m) => {
  if (m === 0) return 'at the start'
  const unit = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (m % 10080 === 0) return unit(m / 10080, 'week')
  if (m % 1440 === 0) return unit(m / 1440, 'day')
  if (m % 60 === 0) return unit(m / 60, 'hour')
  return unit(m, 'minute')
}

/** "in 15 minutes", "in 2 hours", "in 1 day", "now" — for a reminder sent `ms` before the start. */
const describeIn = (ms) => {
  const minutes = Math.round(ms / 60000)
  if (minutes <= 1) return 'now'
  if (minutes < 60) return `in ${minutes} minutes`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.round(hours / 24)
  return `in ${days} day${days === 1 ? '' : 's'}`
}

const detailRows = (event, start, end) => [
  ['What', event.title],
  ['Type', EVENT_TYPE_LABELS[event.type] ?? event.type],
  ['When', describeWhen(event, start, end)],
  ...(describeRepeat(event) ? [['Repeats', describeRepeat(event)]] : []),
  ...(event.location ? [['Where', event.location]] : []),
  ...(event.meetingUrl ? [['Join link', event.meetingUrl]] : []),
  ...(event.reminders?.length
    ? [['Reminders', event.reminders.map((m) => (m === 0 ? 'at the start' : `${describeMinutes(m)} before`)).join(', ')]]
    : []),
]

const textOf = (intro, rows, extra = []) => [intro, '', ...rows.map(([l, v]) => `${l}: ${v}`), ...extra].join('\n')

const HEADINGS = { created: 'Added to your schedule', updated: 'Schedule updated', cancelled: 'Removed from your schedule' }

/** To the member when they add, change or delete one of their events. Carries the calendar invite. */
export const scheduleChangeEmail = ({ kind, organizationName, userName, event, url }) => {
  const rows = detailRows(event)
  const subject = {
    created: `Scheduled: ${event.title} · ${describeWhen(event)}`,
    updated: `Updated: ${event.title} · ${describeWhen(event)}`,
    cancelled: `Cancelled: ${event.title}`,
  }[kind]
  const intro = {
    created: `Hi ${userName}, this is now on your ${env.APP_NAME} schedule. The attached invite adds it to your own calendar.`,
    updated: `Hi ${userName}, you changed this event. The attached invite updates it in your calendar.`,
    cancelled: `Hi ${userName}, you removed this event. The attached invite takes it off your calendar.`,
  }[kind]
  const body = kind !== 'cancelled' && event.description ? event.description : null
  const text = textOf(intro, rows, [...(body ? ['', body] : []), '', `Open your schedule: ${url}`])
  const cancelled = kind === 'cancelled'
  const html = layout({
    organizationName,
    preheader: `${event.title} · ${describeWhen(event)}`,
    badge: cancelled
      ? { label: 'Cancelled', tone: 'red' }
      : { label: EVENT_TYPE_LABELS[event.type] ?? event.type, tone: TONE_OF[event.type] },
    heading: HEADINGS[kind],
    intro,
    highlight: { title: event.title, subtitle: describeWhen(event), tone: cancelled ? 'slate' : TONE_OF[event.type] },
    rows: rows.filter(([label]) => label !== 'What' && label !== 'When' && label !== 'Type'),
    bodyLabel: body ? 'Notes' : undefined,
    body,
    button: event.meetingUrl && !cancelled ? { label: 'Join meeting', url: event.meetingUrl } : { label: 'Open my schedule', url },
    secondary: event.meetingUrl && !cancelled ? { label: 'Open my schedule', url } : undefined,
    footer: `You're receiving this because you manage your schedule in ${env.APP_NAME}. Turn off "Email me a calendar invite" on the event to stop these.`,
  })
  return { subject, html, text }
}

/** The reminder sent before an occurrence, at each time the member chose. */
export const scheduleReminderEmail = ({ organizationName, userName, event, start, end, url }) => {
  const when = describeIn(start.getTime() - Date.now())
  const isDeadline = event.type === 'deadline'
  const subject = isDeadline
    ? `Reminder: "${event.title}" is due ${when}`
    : `Reminder: ${event.title} starts ${when}`
  const intro = isDeadline
    ? `Hi ${userName}, your deadline "${event.title}" is due ${when}.`
    : `Hi ${userName}, "${event.title}" starts ${when}.`
  const rows = detailRows(event, start, end).filter(([label]) => label !== 'Reminders')
  const text = textOf(intro, rows, [...(event.description ? ['', event.description] : []), '', `Open your schedule: ${url}`])
  const html = layout({
    organizationName,
    preheader: `${event.title} · ${describeWhen(event, start, end)}`,
    badge: { label: isDeadline ? `Due ${when}` : `Starts ${when}`, tone: TONE_OF[event.type] },
    heading: isDeadline ? 'Deadline coming up' : 'Coming up',
    intro,
    highlight: { title: event.title, subtitle: describeWhen(event, start, end), tone: TONE_OF[event.type] },
    rows: rows.filter(([label]) => label !== 'What' && label !== 'When'),
    bodyLabel: event.description ? 'Notes' : undefined,
    body: event.description,
    button: event.meetingUrl ? { label: 'Join now', url: event.meetingUrl } : { label: 'Open my schedule', url },
    secondary: event.meetingUrl ? { label: 'Open my schedule', url } : undefined,
    footer: `You set this reminder on your ${env.APP_NAME} schedule. Edit the event to change or remove its reminders.`,
  })
  return { subject, html, text }
}
