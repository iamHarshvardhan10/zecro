import env from '../../config/env.js'
import { COLORS, TONES, escapeHtml, layout, multiline } from './layout.js'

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

  // Numbered points, numbers in the purple chip colour like the app's discussion list.
  const list = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${points
    .map(
      (p, i) => `
              <tr>
                <td valign="top" style="width:40px;padding:14px 0;${i ? `border-top:1px solid ${COLORS.border};` : ''}">
                  <span style="display:inline-block;width:26px;height:26px;line-height:26px;text-align:center;border-radius:13px;background:${TONES.purple.soft};color:${TONES.purple.text};font-size:12px;font-weight:600;">${i + 1}</span>
                </td>
                <td valign="top" style="padding:14px 0;${i ? `border-top:1px solid ${COLORS.border};` : ''}font-size:15px;line-height:1.6;color:${COLORS.ink};">
                  ${multiline(p.content)}${
                    pointMeta(p)
                      ? `<br /><span style="font-size:12px;color:${COLORS.inkMuted};">${escapeHtml(pointMeta(p))}</span>`
                      : ''
                  }
                </td>
              </tr>`,
    )
    .join('')}
            </table>`

  const html = layout({
    organizationName,
    preheader: `${count} from ${longDate}, recorded by ${recordedBy}`,
    badge: { label: 'Daily discussion', tone: 'purple' },
    heading: 'Daily discussion summary',
    intro: 'Hello team, here is a summary of the points discussed today.',
    stats: [
      ['Date', shortDate],
      ['Recorded by', recordedBy],
      ['Points', String(points.length)],
    ],
    content: list,
    button: { label: `View in ${app}`, url: dashboardUrl },
    signature: `Regards,\n${senderName}\n${organizationName}`,
    footer: `You're receiving this because you're a member of ${organizationName} on ${app}.`,
  })

  return { subject, html, text }
}
