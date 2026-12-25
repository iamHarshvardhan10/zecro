import { layout } from './layout.js'

// Zecroo Meet emails: the invitation (with a calendar invite attached) and the cancellation.

const dateFmt = (d, timeZone) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone })
const timeFmt = (d, timeZone, zone = false) =>
  d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone, ...(zone ? { timeZoneName: 'short' } : {}) })

/** "Wed, 16 Dec 2026, 10:00 am – 11:00 am IST", or null for a meeting without a time. */
export const describeMeetingTime = (m) => {
  if (!m.scheduledStart) return null
  const tz = m.timeZone || 'UTC'
  const end = m.scheduledEnd ?? new Date(m.scheduledStart.getTime() + 30 * 60000)
  return `${dateFmt(m.scheduledStart, tz)}, ${timeFmt(m.scheduledStart, tz)} – ${timeFmt(end, tz, true)}`
}

const text = (lines) => lines.filter((l) => l !== null && l !== undefined).join('\n')

export const meetingInviteEmail = ({ organizationName, hostName, meeting, url, recipientName, updated = false }) => {
  const when = describeMeetingTime(meeting)
  const subject = `${updated ? 'Updated: ' : 'Invitation: '}${meeting.title}${when ? ` · ${when}` : ''}`
  const intro = `${recipientName ? `Hi ${recipientName}, ` : ''}${hostName} ${updated ? 'updated' : 'invited you to'} a video meeting with ${organizationName}. Join from your browser: no app or account needed.`
  const rows = [
    ['Host', hostName],
    meeting.client ? ['With', meeting.client.name] : null,
    ['Link', url],
  ].filter(Boolean)
  const html = layout({
    organizationName,
    brand: organizationName, // clients see the organization, not the software behind it
    preheader: `${meeting.title}${when ? ` · ${when}` : ''}`,
    badge: { label: updated ? 'Updated' : 'Video meeting', tone: 'purple' },
    heading: updated ? 'Meeting updated' : "You're invited",
    intro,
    highlight: { title: meeting.title, subtitle: when ?? 'Join any time from the link', tone: 'purple' },
    rows,
    bodyLabel: meeting.description ? 'Agenda' : undefined,
    body: meeting.description ?? undefined,
    button: { label: 'Join meeting', url },
    link: url,
    footer: 'Join from a recent Chrome, Edge, Safari or Firefox, and allow your camera and microphone when asked.',
  })
  return {
    subject,
    html,
    text: text([intro, '', meeting.title, when, meeting.description ? `\nAgenda:\n${meeting.description}` : null, '', `Join: ${url}`]),
  }
}

export const meetingCancelEmail = ({ organizationName, hostName, meeting, recipientName }) => {
  const when = describeMeetingTime(meeting)
  const intro = `${recipientName ? `Hi ${recipientName}, ` : ''}${hostName} cancelled this meeting.`
  const html = layout({
    organizationName,
    brand: organizationName,
    preheader: `Cancelled: ${meeting.title}`,
    badge: { label: 'Cancelled', tone: 'red' },
    heading: 'Meeting cancelled',
    intro,
    highlight: { title: meeting.title, subtitle: when ?? '', tone: 'slate' },
    footer: `The attached update removes it from your calendar.`,
  })
  return { subject: `Cancelled: ${meeting.title}`, html, text: text([intro, '', meeting.title, when]) }
}
