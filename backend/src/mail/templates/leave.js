import env from '../../config/env.js'

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const multiline = (s) => escapeHtml(s).replace(/\r?\n/g, '<br />')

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

const layout = ({ organizationName, heading, intro, rows, body, button, footer }) => {
  const org = escapeHtml(organizationName)
  const table = rows
    .map(
      ([label, value]) => `
              <tr>
                <td style="padding:8px 0;width:140px;font-size:13px;color:#6b7280;vertical-align:top;">${escapeHtml(label)}</td>
                <td style="padding:8px 0;font-size:14px;color:#1f2937;">${escapeHtml(value)}</td>
              </tr>`,
    )
    .join('')
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr><td style="background:#6d28d9;padding:24px 32px;">
            <p style="margin:0;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#ddd6fe;">${org}</p>
            <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">${escapeHtml(heading)}</h1>
          </td></tr>
          <tr><td style="padding:24px 32px 0;">
            <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#4b5563;">${escapeHtml(intro)}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eef0f3;border-bottom:1px solid #eef0f3;">${table}
            </table>
            ${body ? `<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#1f2937;">${multiline(body)}</p>` : ''}
          </td></tr>
          <tr><td style="padding:24px 32px 32px;">
            <a href="${escapeHtml(button.url)}" style="display:inline-block;background:#6d28d9;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">${escapeHtml(button.label)}</a>
          </td></tr>
          <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #eef0f3;">
            <p style="margin:0;font-size:12px;line-height:1.6;color:#9ca3af;">${escapeHtml(footer)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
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
    heading: 'Leave request',
    intro,
    rows,
    body: `Reason:\n${request.reason}`,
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
    heading: approved ? 'Leave approved' : 'Leave rejected',
    intro,
    rows,
    body: request.reviewNote ? `Note from ${reviewerName}:\n${request.reviewNote}` : null,
    button: { label: 'View my leaves', url: dashboardUrl },
    footer: `You're receiving this because you asked for leave at ${organizationName}.`,
  })
  return { subject, html, text }
}
