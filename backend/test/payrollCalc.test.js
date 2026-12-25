import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS, amountInWords, isWorkingDay, lossOfPay, rulesFor, salarySlip } from '../src/services/payrollCalc.js'

// June 2026 starts on a Monday and has 22 weekdays.
const lop = (over = {}) =>
  lossOfPay({
    year: 2026, month: 6, leaves: [], attendance: new Map(), settings: DEFAULT_SETTINGS,
    today: '2026-07-15', trackingFrom: null, joinedOn: null, holidays: new Set(), ...over,
  })
const everyDayWorked = (except = []) =>
  new Map(Array.from({ length: 30 }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`).filter((d) => !except.includes(d)).map((d) => [d, { workedMinutes: 480 }]))
const leave = (over) => ({ type: 'unpaid', duration: 'full_day', from: '2026-06-02', to: '2026-06-02', ...over })
const slip = (amounts, days) => salarySlip({ components: DEFAULT_SETTINGS.components, amounts, lop: { days, workingDays: 22 } })

test('weekly off patterns and holidays', () => {
  const sat = (d) => ({ iso: `2026-06-${d}`, weekday: 6 })
  assert.equal(isWorkingDay(sat('06'), 'sat_sun'), false)
  assert.equal(isWorkingDay(sat('06'), 'sun'), true)
  assert.deepEqual(['06', '13', '20', '27'].map((d) => isWorkingDay(sat(d), 'sun_alt_sat')), [true, false, true, false])
  assert.deepEqual(['06', '13', '20', '27'].map((d) => isWorkingDay(sat(d), 'sun_odd_sat')), [false, true, false, true])
  assert.equal(isWorkingDay({ iso: '2026-06-01', weekday: 1 }, 'sat_sun', new Set(['2026-06-01'])), false)
})

test('no loss of pay without attendance tracking', () => {
  assert.deepEqual([lop().days, lop().workingDays], [0, 22])
})

test('unpaid leave counts working days only, half days as 0.5, paid leave not at all', () => {
  assert.equal(lop({ leaves: [leave({ from: '2026-06-05', to: '2026-06-08' })] }).days, 2) // Fri–Mon
  assert.equal(lop({ leaves: [leave({ duration: 'half_day' })] }).days, 0.5)
  assert.equal(lop({ leaves: [leave({ type: 'sick' })] }).days, 0)
})

test('a holiday during unpaid leave is paid', () => {
  assert.equal(lop({ leaves: [leave({ from: '2026-06-01', to: '2026-06-03' })], holidays: new Set(['2026-06-02']) }).days, 2)
})

test('absences count from the first check-in up to yesterday', () => {
  assert.equal(lop({ trackingFrom: '2026-01-01', attendance: everyDayWorked(['2026-06-09']) }).absent, 1)
  assert.equal(lop({ trackingFrom: '2026-06-29' }).absent, 2)
  assert.equal(lop({ trackingFrom: '2026-01-01', today: '2026-06-03' }).absent, 2)
})

test('a short day costs half; a day never checked out costs nothing', () => {
  const attendance = everyDayWorked()
  attendance.set('2026-06-09', { workedMinutes: 200 })
  attendance.set('2026-06-10', { workedMinutes: null })
  assert.equal(lop({ trackingFrom: '2026-01-01', attendance }).days, 0.5)
})

test('sandwich rule: a weekend between two absences is lost too', () => {
  const input = { trackingFrom: '2026-01-01', attendance: everyDayWorked(['2026-06-05', '2026-06-08']) }
  assert.equal(lop(input).days, 2)
  assert.equal(lop({ ...input, settings: { ...DEFAULT_SETTINGS, sandwichRule: true } }).days, 4)
})

test('days before joining are lost', () => {
  assert.equal(lop({ joinedOn: '2026-06-16' }).days, 15)
})

test('days after the last working day are lost, and aren’t absences', () => {
  const r = lop({ leftOn: '2026-06-10', trackingFrom: '2026-01-01', attendance: everyDayWorked() })
  assert.deepEqual([r.days, r.afterLeaving, r.absent, r.workingDays], [20, 20, 0, 8])
  assert.equal(lop({ leftOn: '2026-06-30' }).days, 0)
  assert.equal(lop({ leftOn: '2026-05-20' }).days, 30)
  assert.equal(lop({ joinedOn: '2026-06-06', leftOn: '2026-06-10' }).days, 25)
})

test('part of a month is paid for the calendar days employed, in months of any length', () => {
  const paid = (year, month, joinedOn, leftOn) => 30 - lop({ year, month, joinedOn, leftOn }).days
  assert.equal(paid(2026, 10, null, '2026-10-10'), 10)
  assert.equal(paid(2026, 10, '2026-10-31'), 1)
  assert.equal(paid(2026, 10, '2026-10-02'), 30) // 30 of 31 days: the full month
  assert.equal(paid(2026, 10, '2026-10-05', '2026-10-14'), 10)
  assert.equal(paid(2026, 2, '2026-02-28'), 1)
  assert.equal(paid(2026, 2, null, '2026-02-10'), 10)
  assert.equal(paid(2028, 2, '2028-02-20'), 10) // leap year
  // The whole month, and none of it
  assert.equal(paid(2026, 10, '2026-10-01', '2026-10-31'), 30)
  assert.equal(paid(2026, 2, '2026-02-01', '2026-02-28'), 30)
  assert.equal(paid(2026, 10, '2026-11-15'), 0)
  assert.equal(paid(2026, 2, '2026-03-15'), 0)
})

test('unpaid leave comes off the days employed', () => {
  const r = lop({ year: 2026, month: 10, leftOn: '2026-10-10', leaves: [leave({ from: '2026-10-05', to: '2026-10-06' })] })
  assert.deepEqual([r.afterLeaving, r.unpaidLeave, 30 - r.days], [20, 2, 8])
})

test('a member’s own rules override the organization’s, including "off"', () => {
  const rules = rulesFor(DEFAULT_SETTINGS, { countAbsences: false, halfDayHours: '5', weeklyOff: null })
  assert.deepEqual([rules.countAbsences, rules.halfDayHours, rules.weeklyOff], [false, 5, 'sat_sun'])
})

test('a day of pay is gross ÷ 30', () => {
  const s = slip({ basic: 20000, hra: 10000, pf: 1800 }, 2)
  assert.deepEqual([s.grossEarnings, s.lopAmount, s.totalDeductions, s.netPay, s.paidDays], [30000, 2000, 3800, 26200, 28])
})

test('net pay never goes below zero', () => {
  const amounts = { basic: 30000, pf: 1800, tds: 500 }
  assert.deepEqual([slip(amounts, 30).netPay, slip(amounts, 30).totalDeductions], [0, 30000])
  // One day's pay (1000) left: PF takes it all, nothing remains for TDS, and the lines still add up.
  const s = slip(amounts, 29)
  assert.deepEqual([s.netPay, s.deductions.find((d) => d.key === 'pf').amount, s.deductions.find((d) => d.key === 'tds').amount], [0, 1000, 0])
  assert.equal(slip(amounts, 0).netPay, 27700)
})

test('amounts in words use lakh and crore', () => {
  assert.equal(amountInWords(156500), 'One Lakh Fifty-Six Thousand Five Hundred')
  assert.equal(amountInWords(12500000), 'One Crore Twenty-Five Lakh')
  assert.equal(amountInWords(56500.5), 'Fifty-Six Thousand Five Hundred and Fifty Paise')
})
