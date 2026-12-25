// Builds an iCalendar (RFC 5545) file for one event, so mail apps can add it to the member's calendar.
// The UID stays the same for the life of the event and SEQUENCE grows with every change, so an
// updated or cancelled invite replaces the earlier one instead of adding a second copy.

import env from '../config/env.js'
import { zonedParts } from './recurrence.js'

const pad = (n) => String(n).padStart(2, '0')
const utcStamp = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
const localDate = (d, tz) => {
  const p = zonedParts(d, tz)
  return `${p.year}${pad(p.month)}${pad(p.day)}`
}
const localStamp = (d, tz) => {
  const p = zonedParts(d, tz)
  return `${p.year}${pad(p.month)}${pad(p.day)}T${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`
}

const escapeText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

// Lines longer than 75 octets are folded: CRLF followed by a space.
const fold = (line) => {
  const out = []
  let rest = line
  while (Buffer.byteLength(rest) > 75) {
    let cut = 74
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut -= 1
    out.push(rest.slice(0, cut))
    rest = ` ${rest.slice(cut)}`
  }
  out.push(rest)
  return out.join('\r\n')
}

const RRULES = {
  daily: 'FREQ=DAILY',
  weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  weekly: 'FREQ=WEEKLY',
  monthly: 'FREQ=MONTHLY',
}

const uidOf = (event) => `${event.id}@${new URL(env.CLIENT_URL).hostname || 'zecroo'}`

/**
 * @param event   the CalendarEvent row
 * @param method  'PUBLISH' (new or changed) or 'CANCEL'
 */
export const buildIcs = (event, { method = 'PUBLISH', organizerEmail, attendeeEmail, url, productName = env.APP_NAME } = {}) => {
  const tz = event.timeZone || 'UTC'
  const repeating = event.recurrence && event.recurrence !== 'none'
  const isDeadline = event.type === 'deadline'

  // Times: all-day events use dates; repeating ones carry the zone so the repeat keeps local time.
  let start
  let end
  if (event.allDay) {
    start = `DTSTART;VALUE=DATE:${localDate(event.startsAt, tz)}`
    end = `DTEND;VALUE=DATE:${localDate(event.endsAt, tz)}`
  } else if (repeating) {
    start = `DTSTART;TZID=${tz}:${localStamp(event.startsAt, tz)}`
    // A deadline is a moment; give calendars a 15-minute slot so it is visible.
    const endAt = isDeadline ? new Date(event.startsAt.getTime() + 15 * 60000) : event.endsAt
    end = `DTEND;TZID=${tz}:${localStamp(endAt, tz)}`
  } else {
    start = `DTSTART:${utcStamp(event.startsAt)}`
    const endAt = isDeadline ? new Date(event.startsAt.getTime() + 15 * 60000) : event.endsAt
    end = `DTEND:${utcStamp(endAt)}`
  }

  const description = [event.description, event.meetingUrl ? `Join: ${event.meetingUrl}` : null, url ? `Open in ${env.APP_NAME}: ${url}` : null]
    .filter(Boolean)
    .join('\n\n')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${productName}//Scheduling//EN`,
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
    'BEGIN:VEVENT',
    `UID:${uidOf(event)}`,
    `SEQUENCE:${event.sequence ?? 0}`,
    `DTSTAMP:${utcStamp(new Date())}`,
    start,
    end,
    ...(repeating
      ? [`RRULE:${RRULES[event.recurrence]}${event.recurrenceUntil ? `;UNTIL=${utcStamp(event.recurrenceUntil)}` : ''}`]
      : []),
    `SUMMARY:${escapeText(isDeadline ? `Deadline: ${event.title}` : event.title)}`,
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
    ...(event.meetingUrl ? [`URL:${event.meetingUrl}`] : []),
    ...(organizerEmail ? [`ORGANIZER:mailto:${organizerEmail}`] : []),
    ...(attendeeEmail ? [`ATTENDEE;PARTSTAT=ACCEPTED:mailto:${attendeeEmail}`] : []),
    `STATUS:${method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'TRANSP:OPAQUE',
    // The same reminders inside the member's own calendar app.
    ...(method === 'CANCEL'
      ? []
      : (event.reminders ?? []).flatMap((m) => [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escapeText(event.title)}`,
          `TRIGGER:-PT${m}M`,
          'END:VALARM',
        ])),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}
