import env from '../../config/env.js'
import { COLORS, escapeHtml, layout, multiline } from './layout.js'

// Proposal emails.
//   proposalEmail        to the client: the organization's message, the PDF attached, and a button to
//                        view and accept or decline online. Carries the organization's name, not Zecroo's.
//   proposalOwnerEmail   to the proposal's owner: viewed / accepted / declined / no reply / expired.

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export const proposalEmail = ({ organizationName, senderName, senderEmail, number, title, total, validUntil, message, link, filename }) => {
  const html = `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light only" /><title>${escapeHtml(title)}</title></head>
  <body style="margin:0;padding:0;background:${COLORS.surface};font-family:${FONT};color:${COLORS.ink};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};">
      <tr><td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${COLORS.white};border:1px solid ${COLORS.border};border-radius:20px;border-collapse:separate;">
          <tr><td style="padding:28px 28px 8px;">
            <p style="margin:0;font-size:13px;line-height:18px;color:${COLORS.inkSubtle};">${escapeHtml(organizationName)} · Proposal ${escapeHtml(number)}</p>
            <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;line-height:1.3;color:${COLORS.ink};">${escapeHtml(title)}</h1>
          </td></tr>
          <tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;color:${COLORS.ink};">${multiline(message)}</td></tr>
          <tr><td style="padding:12px 28px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};border-radius:14px;border-collapse:separate;">
              <tr>
                <td style="padding:14px 18px;font-size:13px;color:${COLORS.inkMuted};">Total (incl. GST)<br /><span style="font-size:18px;font-weight:600;color:${COLORS.ink};">${money(total)}</span></td>
                ${validUntil ? `<td style="padding:14px 18px;font-size:13px;color:${COLORS.inkMuted};" align="right">Valid until<br /><span style="font-size:15px;color:${COLORS.ink};">${escapeHtml(validUntil)}</span></td>` : ''}
              </tr>
            </table>
          </td></tr>
          <tr><td style="padding:12px 28px 8px;">
            <a href="${escapeHtml(link)}" style="display:inline-block;background:${COLORS.ink};color:${COLORS.white};text-decoration:none;font-weight:500;font-size:15px;line-height:24px;padding:10px 22px;border-radius:999px;">View &amp; respond online</a>
            <p style="margin:10px 0 0;font-size:12px;line-height:1.6;color:${COLORS.inkSubtle};">Read the proposal and accept or decline it in your browser. The PDF (${escapeHtml(filename)}) is attached too.<br />Or open: <a href="${escapeHtml(link)}" style="color:${COLORS.ink};word-break:break-all;">${escapeHtml(link)}</a></p>
          </td></tr>
          <tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLORS.border};font-size:13px;line-height:1.6;color:${COLORS.inkMuted};">
            ${escapeHtml(senderName)} · ${escapeHtml(organizationName)}<br />
            Reply to this email to reach ${escapeHtml(senderName)} at <a href="mailto:${escapeHtml(senderEmail)}" style="color:${COLORS.ink};">${escapeHtml(senderEmail)}</a>.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
  const text = [
    message,
    '',
    `Proposal ${number}: ${title}`,
    `Total (incl. GST): ${money(total)}${validUntil ? ` · valid until ${validUntil}` : ''}`,
    '',
    `View and accept or decline online: ${link}`,
    `The PDF (${filename}) is attached.`,
    '',
    `${senderName} · ${organizationName}`,
  ].join('\n')
  return { html, text }
}

const COPY = {
  viewed: { badge: ['Viewed', 'blue'], heading: (p) => `${p.client} opened ${p.number}`, intro: 'They’re reading it now. A good moment to follow up.' },
  accepted: { badge: ['Accepted', 'lime'], heading: (p) => `${p.client} accepted ${p.number}`, intro: 'The deal is marked won. Start the project from the CRM.' },
  declined: { badge: ['Declined', 'red'], heading: (p) => `${p.client} declined ${p.number}`, intro: 'Revise it and send again, or mark the deal lost.' },
  reminder: { badge: ['No reply yet', 'amber'], heading: (p) => `No reply on ${p.number} yet`, intro: 'A follow-up has been added to your CRM list.' },
  expired: { badge: ['Expired', 'slate'], heading: (p) => `${p.number} has expired`, intro: 'The client can no longer accept it online. Revise it with new dates to send again.' },
}

/** event: viewed | accepted | declined | reminder | expired */
export const proposalOwnerEmail = ({ event, organizationName, proposal, detail }) => {
  const c = COPY[event]
  const url = `${env.CLIENT_URL}/dashboard/proposals?proposal=${proposal.id}`
  const heading = c.heading(proposal)
  const rows = [
    ['Proposal', `${proposal.number} · ${proposal.title}`],
    ['Client', proposal.client],
    ['Value', money(proposal.value)],
    ...(detail ? [[event === 'accepted' ? 'Signed by' : event === 'declined' ? 'Reason' : 'Note', detail]] : []),
  ]
  const html = layout({
    organizationName,
    preheader: heading,
    badge: { label: c.badge[0], tone: c.badge[1] },
    heading,
    intro: c.intro,
    rows,
    button: { label: 'Open the proposal', url },
  })
  const text = [heading, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', url].join('\n')
  return { subject: `${heading} · ${organizationName}`, html, text }
}
