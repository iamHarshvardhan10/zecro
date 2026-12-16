import env from '../../config/env.js'
import { layout } from './layout.js'

export const LEAVE_TYPE_LABELS = { vacation: 'Casual / vacation', sick: 'Sick', personal: 'Personal', parental: 'Parental' }
const HALF_LABELS = { first_half: 'first half', second_half: 'second half' }

// Leave dates are DB DATEs (midnight UTC): format in UTC so they don't shift a day.
const fmt = (d) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dayCount = (n) => `${n} day${n === 1 ? '' : 's'}`

/** "Mon, 21 Dec 2026 (first half)" or "Mon, 21 Dec 2026 → Wed, 23 Dec 2026" */
export const describeDates = ({ from, to, duration, halfDayPeriod }) => {
  if (duration === 'half_day') return `${fmt(from)} (${HALF_LABELS[halfDayPeriod]})`
  return from.getTime() === to.getTime() ? fmt(from) : `${fmt(from)} → ${fmt(to)}`
}

/** To HR when a member asks for leave. Replies go to the member (set replyTo when sending). */
export const leaveRequestEmail = ({ organizationName, employeeName, request, balance, dashboardUrl }) => {
  const dates = describeDates(request)
  const type = LEAVE_TYPE_LABELS[request.type]
  const subject = `Leave request: ${employeeName} · ${dates} · ${dayCount(request.days)}`
  const rows = [
    ['Employee', employeeName],
    ['Type', type],
    ['Dates', dates],
    ['Days', dayCount(request.days)],
    [`Balance ${balance.year}`, `${balance.remaining} of ${balance.total} days left before this request`],
  ]
  const intro = `${employeeName} has asked for leave. Approve or reject it in ${env.APP_NAME}.`
  const text = [
    intro,
    '',
    ...rows.map(([l, v]) => `${l}: ${v}`),
    '',
    'Reason:',
    request.reason,
    '',
    `Review: ${dashboardUrl}`,
  ].join('\n')
  const html = layout({
    organizationName,
    preheader: `${type} leave · ${dates} · ${dayCount(request.days)}`,
    badge: { label: 'Waiting for approval', tone: 'amber' },
    heading: 'Leave request',
    intro,
    highlight: { title: `${employeeName} · ${type} leave`, subtitle: `${dates} · ${dayCount(request.days)}`, tone: 'blue' },
    rows: rows.filter(([label]) => label.startsWith('Balance')),
    bodyLabel: 'Reason',
    body: request.reason,
    button: { label: 'Review request', url: dashboardUrl },
    footer: `Reply to this email to answer ${employeeName} directly.`,
  })
  return { subject, html, text }
}

/** To the member when HR approves or rejects their leave. */
export const leaveDecisionEmail = ({ organizationName, employeeName, reviewerName, request, balance, dashboardUrl }) => {
  const approved = request.status === 'approved'
  const dates = describeDates(request)
  const subject = `Your leave for ${dates} was ${approved ? 'approved' : 'rejected'}`
  const rows = [
    ['Type', LEAVE_TYPE_LABELS[request.type]],
    ['Dates', dates],
    ['Days', dayCount(request.days)],
    ['Decision', `${approved ? 'Approved' : 'Rejected'} by ${reviewerName}`],
    [`Leave left in ${balance.year}`, `${balance.remaining} of ${balance.total} days`],
  ]
  const intro = `Hi ${employeeName}, your leave request has been ${approved ? 'approved' : 'rejected'}.`
  const text = [
    intro,
    '',
    ...rows.map(([l, v]) => `${l}: ${v}`),
    ...(request.reviewNote ? ['', 'Note:', request.reviewNote] : []),
    '',
    `View your leaves: ${dashboardUrl}`,
  ].join('\n')
  const html = layout({
    organizationName,
    preheader: `${LEAVE_TYPE_LABELS[request.type]} leave · ${dates}`,
    badge: approved ? { label: 'Approved', tone: 'lime' } : { label: 'Rejected', tone: 'red' },
    heading: approved ? 'Leave approved' : 'Leave rejected',
    intro,
    highlight: {
      title: `${LEAVE_TYPE_LABELS[request.type]} leave`,
      subtitle: `${dates} · ${dayCount(request.days)}`,
      tone: approved ? 'lime' : 'pink',
    },
    rows: rows.filter(([label]) => label === 'Decision' || label.startsWith('Leave left')),
    bodyLabel: request.reviewNote ? `Note from ${reviewerName}` : undefined,
    body: request.reviewNote || null,
    button: { label: 'View my leaves', url: dashboardUrl },
    footer: `You're receiving this because you asked for leave at ${organizationName}.`,
  })
  return { subject, html, text }
}
