import env from '../../config/env.js'

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Keep the line breaks the note-taker typed.
const multiline = (s) => escapeHtml(s).replace(/\r?\n/g, '<br />')

// "18:30" → "6:30 PM"
export const formatTime = (hhmm) => {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

// "Time · Assigned to X", leaving out whichever is missing.
const pointMeta = (p) =>
  [formatTime(p.time), p.assigneeName && `Assigned to ${p.assigneeName}`].filter(Boolean).join(' · ')

/**
 * Daily discussion summary sent to every active member of the organization.
 * `date` is a DB DATE (midnight UTC), so it is formatted in UTC to avoid showing the day before.
 * `points` is [{ content, time, authorName, assigneeName }] in meeting order.
 */
export const discussionSummaryEmail = ({ organizationName, date, scribeName, senderName, points, dashboardUrl }) => {
  const app = env.APP_NAME
  const longDate = date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const shortDate = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const recordedBy = scribeName || senderName
  const count = `${points.length} discussion point${points.length === 1 ? '' : 's'}`
  const subject = `Daily discussion summary · ${shortDate} · ${organizationName}`

  const text = [
    `${organizationName}: daily discussion summary`,
    longDate,
    `Recorded by ${recordedBy} · ${count}`,
    '',
    ...points.map((p, i) => {
      const meta = pointMeta(p)
      return `${i + 1}. ${p.content.replace(/\r?\n/g, '\n   ')}${meta ? `\n   (${meta})` : ''}`
    }),
    '',
    `View in ${app}: ${dashboardUrl}`,
    '',
    `You're receiving this because you're a member of ${organizationName} on ${app}.`,
  ].join('\n')

  const rows = points
    .map(
      (p, i) => `
              <tr>
                <td valign="top" style="width:36px;padding:14px 0;border-top:1px solid #eef0f3;">
                  <span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:12px;background:#f3e8ff;color:#6d28d9;font-size:12px;font-weight:700;">${i + 1}</span>
                </td>
                <td valign="top" style="padding:14px 0;border-top:1px solid #eef0f3;font-size:15px;line-height:1.6;color:#1f2937;">
                  ${multiline(p.content)}${
                    pointMeta(p)
                      ? `<br /><span style="font-size:12px;color:#6b7280;">${escapeHtml(pointMeta(p))}</span>`
                      : ''
                  }
                </td>
              </tr>`,
    )
    .join('')

  const org = escapeHtml(organizationName)
  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr><td style="background:#6d28d9;padding:24px 32px;">
            <p style="margin:0;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#ddd6fe;">${org}</p>
            <h1 style="margin:6px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">Daily discussion summary</h1>
          </td></tr>
          <tr><td style="padding:24px 32px 8px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:8px;">
              <tr>
                <td style="padding:12px 16px;font-size:13px;color:#6b7280;">
                  <strong style="display:block;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#9ca3af;">Date</strong>
                  <span style="font-size:14px;color:#1f2937;">${escapeHtml(longDate)}</span>
                </td>
                <td style="padding:12px 16px;font-size:13px;color:#6b7280;">
                  <strong style="display:block;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#9ca3af;">Recorded by</strong>
                  <span style="font-size:14px;color:#1f2937;">${escapeHtml(recordedBy)}</span>
                </td>
                <td style="padding:12px 16px;font-size:13px;color:#6b7280;">
                  <strong style="display:block;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:#9ca3af;">Points</strong>
                  <span style="font-size:14px;color:#1f2937;">${points.length}</span>
                </td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:16px 32px 0;">
            <p style="margin:0 0 4px;font-size:15px;line-height:1.6;color:#4b5563;">
              Hello team, here is a summary of the points discussed today.
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">${rows}
            </table>
          </td></tr>
          <tr><td style="padding:24px 32px 32px;">
            <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#6d28d9;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">View in ${escapeHtml(app)}</a>
            <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#4b5563;">
              Regards,<br /><strong>${escapeHtml(senderName)}</strong><br />${org}
            </p>
          </td></tr>
          <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #eef0f3;">
            <p style="margin:0;font-size:12px;line-height:1.6;color:#9ca3af;">
              You're receiving this because you're a member of ${org} on ${escapeHtml(app)}.
            </p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  return { subject, html, text }
}
