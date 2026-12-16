// Time-zone and repeat helpers for calendar events.
//
// A repeating event is stored once. Its occurrences keep the same wall-clock time in the event's
// own time zone (a weekly 09:00 stand-up stays at 09:00 when the clocks change), so stepping is
// done on local dates and converted back to UTC instants.

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_STEPS = 2000 // safety net for one expansion

const formatters = new Map()
const formatterFor = (timeZone) => {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timeZone, f)
  }
  return f
}

export const isValidTimeZone = (timeZone) => {
  try {
    formatterFor(timeZone)
    return true
  } catch {
    return false
  }
}

/** Wall-clock parts of an instant in a time zone. */
export const zonedParts = (date, timeZone) => {
  const p = Object.fromEntries(formatterFor(timeZone).formatToParts(date).map((x) => [x.type, x.value]))
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
    ms: date.getUTCMilliseconds(),
  }
}

const offsetAt = (instantMs, timeZone) => {
  const p = zonedParts(new Date(instantMs), timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.ms) - instantMs
}

/** The UTC instant of a wall-clock time in a time zone. */
export const zonedToUtc = ({ year, month, day, hour, minute, second = 0, ms = 0 }, timeZone) => {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms)
  const first = offsetAt(asUtc, timeZone)
  let t = asUtc - first
  const second_ = offsetAt(t, timeZone)
  if (second_ !== first) t = asUtc - second_
  return new Date(t)
}

/** Adds days/months to a local calendar date. Returns null when the month has no such day (31st). */
const shiftLocalDate = ({ year, month, day }, { days = 0, months = 0 }) => {
  const d = new Date(Date.UTC(year, month - 1 + months, day + days))
  if (months && d.getUTCDate() !== day) return null
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), dow: d.getUTCDay() }
}

/**
 * Start instants of an event's occurrences that overlap [from, to).
 * A zero-length occurrence (a deadline) counts when it starts inside the range.
 */
export const occurrenceStarts = (event, from, to) => {
  const start = event.startsAt.getTime()
  const duration = event.endsAt.getTime() - start
  const fromMs = from.getTime()
  const toMs = to.getTime()
  const overlaps = (s) => s < toMs && (s + duration > fromMs || s >= fromMs)

  if (event.recurrence === 'none') return overlaps(start) ? [event.startsAt] : []

  const untilMs = event.recurrenceUntil ? event.recurrenceUntil.getTime() : Infinity
  const tz = event.timeZone || 'UTC'
  const base = zonedParts(event.startsAt, tz)

  // Jump close to the range instead of walking from the first occurrence.
  const gap = Math.max(0, fromMs - duration - start)
  let n = 0
  if (event.recurrence === 'daily' || event.recurrence === 'weekdays') n = Math.max(0, Math.floor(gap / DAY_MS) - 2)
  else if (event.recurrence === 'weekly') n = Math.max(0, Math.floor(gap / (7 * DAY_MS)) - 1)
  else if (event.recurrence === 'monthly') n = Math.max(0, Math.floor(gap / (31 * DAY_MS)) - 1)

  const result = []
  for (let steps = 0; steps < MAX_STEPS; steps += 1, n += 1) {
    const local =
      event.recurrence === 'weekly'
        ? shiftLocalDate(base, { days: 7 * n })
        : event.recurrence === 'monthly'
          ? shiftLocalDate(base, { months: n })
          : shiftLocalDate(base, { days: n })
    if (!local) continue // e.g. no 31st this month
    if (event.recurrence === 'weekdays' && (local.dow === 0 || local.dow === 6)) continue

    const occ = zonedToUtc({ ...base, year: local.year, month: local.month, day: local.day }, tz).getTime()
    if (occ >= toMs || occ > untilMs) break
    if (occ >= start && overlaps(occ)) result.push(new Date(occ))
  }
  return result
}

/** The occurrences of an event in [from, to): { start, end }. */
export const occurrences = (event, from, to) => {
  const duration = event.endsAt.getTime() - event.startsAt.getTime()
  return occurrenceStarts(event, from, to).map((start) => ({ start, end: new Date(start.getTime() + duration) }))
}
