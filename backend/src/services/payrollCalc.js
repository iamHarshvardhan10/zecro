// Payroll arithmetic, kept free of database access so it can be tested on its own.
//
// Loss of pay (LOP) for a month, in days:
//   - before joining / after leaving
//                      someone employed for part of the month is paid for the calendar days they were
//                      employed, so these are 30 − those days (never below 0), whatever the month's length
//   - unpaid leave     approved leave of a type the organization doesn't pay for, on working days
//                      (a half day counts 0.5)
//   - absent           working days with no check-in and no approved leave (half if a half-day
//                      leave covers the other half), counted only when the organization tracks
//                      attendance, from its first check-in on, up to yesterday
//   - short days       days checked in and out but worked under halfDayHours: 0.5 each
//   - sandwiched offs  with the sandwich rule on: weekly offs and holidays between two working days
//                      that are both full days of loss of pay (e.g. absent Friday and Monday → Sat + Sun too)
// Working days depend on the weekly off (weeklyOff) and the organization's holidays; both are paid. The weekly off, absences,
// short-day hours and sandwich rule are the organization's unless the member has their own (rulesFor).
// One day of pay is monthly gross ÷ 30; LOP never takes more than the gross, and the other deductions
// never take more than what's left after it, so net pay is never below zero.

export const DAYS_PER_MONTH = 30

export const DEFAULT_COMPONENTS = [
  { key: 'basic', label: 'Basic', type: 'earning' },
  { key: 'hra', label: 'House rent allowance', type: 'earning' },
  { key: 'special_allowance', label: 'Special allowance', type: 'earning' },
  { key: 'bonus', label: 'Bonus', type: 'earning' },
  { key: 'pf', label: 'Provident fund', type: 'deduction' },
  { key: 'professional_tax', label: 'Professional tax', type: 'deduction' },
  { key: 'tds', label: 'TDS', type: 'deduction' },
  { key: 'other_deductions', label: 'Other deductions', type: 'deduction' },
]

export const DEFAULT_SETTINGS = {
  components: DEFAULT_COMPONENTS,
  paidLeaveTypes: ['vacation', 'sick', 'parental'],
  countAbsences: true,
  halfDayHours: 4,
  weeklyOff: 'sat_sun',
  sandwichRule: false,
  templateId: null,
}

const pad = (n) => String(n).padStart(2, '0')
const round1 = (n) => Math.round(n * 10) / 10
export const round2 = (n) => Math.round(n * 100) / 100

/** "2026-12-01"… for every day of the month, with its weekday (0 = Sunday). */
export const daysOfMonth = (year, month) => {
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => {
    const iso = `${year}-${pad(month)}-${pad(i + 1)}`
    return { iso, weekday: new Date(`${iso}T00:00:00Z`).getUTCDay() }
  })
}

// sun_alt_sat: 2nd and 4th Saturdays off; sun_odd_sat: 1st and 3rd. Two groups on the two
// patterns keep the office staffed every Saturday.
export const WEEKLY_OFF = ['sat_sun', 'sun', 'sun_alt_sat', 'sun_odd_sat']

// Rules a member's salary record can override (null there = the organization's rule).
export const MEMBER_RULE_KEYS = ['weeklyOff', 'countAbsences', 'halfDayHours', 'sandwichRule']

/** The organization's settings with a member's own rules laid over them. */
export const rulesFor = (settings, overrides) => {
  const rules = { ...settings }
  for (const key of MEMBER_RULE_KEYS) {
    if (overrides?.[key] != null) rules[key] = key === 'halfDayHours' ? Number(overrides[key]) : overrides[key]
  }
  return rules
}

/** Whether a day is a working day under a weekly off pattern. holidays: a Set of ISO dates. */
export const isWorkingDay = ({ iso, weekday }, weeklyOff = 'sat_sun', holidays = null) => {
  if (holidays?.has(iso)) return false
  if (weekday === 0) return false
  if (weekday !== 6) return true
  if (weeklyOff === 'sun') return true
  const nth = Math.ceil(Number(iso.slice(8, 10)) / 7) // which Saturday of the month
  if (weeklyOff === 'sun_alt_sat') return nth !== 2 && nth !== 4
  if (weeklyOff === 'sun_odd_sat') return nth !== 1 && nth !== 3
  return false
}

/**
 * @param leaves      approved leave overlapping the month: [{ type, duration, from, to }] (ISO dates)
 * @param attendance  Map iso date → { workedMinutes: number | null } (null: never checked out)
 * @param settings    { paidLeaveTypes, countAbsences, halfDayHours, weeklyOff, sandwichRule }
 * @param today       ISO date in the organization's time zone (days from today on aren't counted absent)
 * @param trackingFrom ISO date of the organization's first check-in, or null if it never used attendance
 * @param joinedOn    ISO date of joining, or null
 * @param leftOn      ISO last working day, or null
 * @param holidays    Set of ISO dates the organization is closed (paid, like a weekly off)
 */
export const lossOfPay = ({ year, month, leaves, attendance, settings, today, trackingFrom, joinedOn, leftOn, holidays }) => {
  const paid = new Set(settings.paidLeaveTypes)
  const shortMinutes = Number(settings.halfDayHours) * 60
  const result = {
    workingDays: 0,
    beforeJoining: 0,
    afterLeaving: 0,
    unpaidLeave: 0,
    absent: 0,
    shortDays: 0,
    sandwiched: 0,
    days: 0,
    details: [],
  }
  // Per day: "off" (weekly off or holiday), "out" (before joining or after leaving) or the day's loss of pay (0, 0.5 or 1).
  const dayLop = []

  for (const day of daysOfMonth(year, month)) {
    const { iso } = day
    if (joinedOn && iso < joinedOn) {
      result.beforeJoining += 1
      dayLop.push({ iso, state: 'out' })
      continue
    }
    if (leftOn && iso > leftOn) {
      result.afterLeaving += 1
      dayLop.push({ iso, state: 'out' })
      continue
    }
    if (!isWorkingDay(day, settings.weeklyOff, holidays)) {
      dayLop.push({ iso, state: 'off' })
      continue
    }
    result.workingDays += 1

    let covered = 0
    let unpaid = 0
    for (const leave of leaves) {
      if (leave.from > iso || leave.to < iso) continue
      const share = leave.duration === 'half_day' ? 0.5 : 1
      covered += share
      if (!paid.has(leave.type)) unpaid += share
    }
    covered = Math.min(1, covered)
    unpaid = Math.min(1, unpaid)
    let lost = 0
    if (unpaid) {
      result.unpaidLeave += unpaid
      lost += unpaid
      result.details.push({ date: iso, kind: 'unpaid_leave', days: unpaid })
    }

    const tracked = settings.countAbsences && trackingFrom && iso >= trackingFrom && iso < today
    const open = 1 - covered
    if (tracked && open > 0) {
      const record = attendance.get(iso)
      if (!record) {
        result.absent += open
        lost += open
        result.details.push({ date: iso, kind: 'absent', days: open })
      } else if (open === 1 && record.workedMinutes != null && record.workedMinutes < shortMinutes) {
        result.shortDays += 0.5
        lost += 0.5
        result.details.push({ date: iso, kind: 'short_day', days: 0.5 })
      }
    }
    dayLop.push({ iso, state: Math.min(1, lost) })
  }

  // Sandwich rule: a run of weekly offs and holidays between two full-LOP working days (within the month).
  if (settings.sandwichRule) {
    for (let i = 0; i < dayLop.length; i++) {
      if (dayLop[i].state !== 'off') continue
      let j = i
      while (j < dayLop.length && dayLop[j].state === 'off') j++
      const before = dayLop[i - 1]?.state
      const after = dayLop[j]?.state
      if (before === 1 && after === 1) {
        const run = j - i
        result.sandwiched += run
        result.details.push({ date: dayLop[i].iso, kind: 'sandwiched_off', days: run })
      }
      i = j - 1
    }
  }

  // Months aren't all 30 days long: even that out, so that 30 − these days = the days employed.
  const uneven = DAYS_PER_MONTH - dayLop.length
  if (result.afterLeaving) result.afterLeaving += uneven
  else if (result.beforeJoining) result.beforeJoining += uneven

  if (result.beforeJoining) result.details.unshift({ date: joinedOn, kind: 'before_joining', days: result.beforeJoining })
  if (result.afterLeaving) result.details.push({ date: leftOn, kind: 'after_leaving', days: result.afterLeaving })
  result.details.sort((a, b) => a.date.localeCompare(b.date))
  const total = result.beforeJoining + result.afterLeaving + result.unpaidLeave + result.absent + result.shortDays + result.sandwiched
  result.days = round1(Math.min(DAYS_PER_MONTH, total))
  return result
}

/** Earnings, deductions (with loss of pay) and net pay for a month. */
export const salarySlip = ({ components, amounts, lop }) => {
  const line = (c) => ({ key: c.key, label: c.label, amount: round2(Number(amounts?.[c.key]) || 0) })
  const earnings = components.filter((c) => c.type === 'earning').map(line)
  const gross = round2(earnings.reduce((s, e) => s + e.amount, 0))
  const dayRate = gross / DAYS_PER_MONTH
  const lopAmount = round2(Math.min(gross, dayRate * lop.days))
  // Each deduction takes at most what the ones before it left.
  let left = round2(gross - lopAmount)
  const deductions = components.filter((c) => c.type === 'deduction').map((c) => {
    const d = line(c)
    d.amount = Math.min(d.amount, left)
    left = round2(left - d.amount)
    return d
  })
  const componentDeductions = round2(deductions.reduce((s, d) => s + d.amount, 0))
  const totalDeductions = round2(componentDeductions + lopAmount)
  return {
    earnings,
    deductions,
    grossEarnings: gross,
    dayRate: round2(dayRate),
    lopDays: lop.days,
    lopAmount,
    totalDeductions,
    netPay: round2(gross - totalDeductions),
    paidDays: round1(DAYS_PER_MONTH - lop.days),
    workingDays: lop.workingDays,
    lop,
  }
}

// ---------- Formatting ----------

/** 125000 → "1,25,000"; 99.5 → "99.50" */
export const money = (n) =>
  Number(n).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2,
    maximumFractionDigits: 2,
  })

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`)
const belowThousand = (n) =>
  [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', n % 100 ? belowHundred(n % 100) : ''].filter(Boolean).join(' ')

/** Indian numbering: 156500 → "One Lakh Fifty-Six Thousand Five Hundred". */
const integerWords = (n) => {
  if (n === 0) return 'Zero'
  const parts = []
  const crore = Math.floor(n / 1e7)
  const lakh = Math.floor((n % 1e7) / 1e5)
  const thousand = Math.floor((n % 1e5) / 1e3)
  const rest = n % 1e3
  if (crore) parts.push(`${integerWords(crore)} Crore`)
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`)
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`)
  if (rest) parts.push(belowThousand(rest))
  return parts.join(' ')
}

/** 56500.5 → "Fifty-Six Thousand Five Hundred and Fifty Paise" */
export const amountInWords = (amount) => {
  const value = Math.max(0, round2(Number(amount) || 0))
  const rupees = Math.floor(value)
  const paise = Math.round((value - rupees) * 100)
  return paise ? `${integerWords(rupees)} and ${belowHundred(paise)} Paise` : integerWords(rupees)
}

export const monthLabel = (year, month) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
