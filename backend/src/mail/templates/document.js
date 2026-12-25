import { COLORS, escapeHtml, multiline } from './layout.js'

// The email a document is sent with. It goes to the organization's clients, so it carries the
// organization's name rather than the Zecroo marketing layout: a plain card with the sender's message
// and the list of attached files.

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export const documentEmail = ({ organizationName, senderName, senderEmail, title, message, filenames }) => {
  const files = filenames
    .map(
      (name) =>
        `<tr><td style="padding:10px 14px;background:${COLORS.surface};border-radius:10px;font-size:14px;line-height:20px;color:${COLORS.ink};">&#128206;&nbsp; ${escapeHtml(name)}</td></tr><tr><td style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>`,
    )
    .join('')

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${COLORS.surface};font-family:${FONT};color:${COLORS.ink};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};">
      <tr><td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${COLORS.white};border:1px solid ${COLORS.border};border-radius:20px;border-collapse:separate;">
          <tr><td style="padding:28px 28px 8px;">
            <p style="margin:0;font-size:13px;line-height:18px;color:${COLORS.inkSubtle};">${escapeHtml(organizationName)}</p>
            <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;line-height:1.3;color:${COLORS.ink};">${escapeHtml(title)}</h1>
          </td></tr>
          <tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;color:${COLORS.ink};">${multiline(message)}</td></tr>
          <tr><td style="padding:16px 28px 24px;">
            <p style="margin:0 0 8px;font-size:12px;line-height:16px;color:${COLORS.inkSubtle};">Attached</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;">${files}</table>
          </td></tr>
          <tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLORS.border};font-size:13px;line-height:1.6;color:${COLORS.inkMuted};">
            ${escapeHtml(senderName)} &middot; ${escapeHtml(organizationName)}<br />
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
    `Attached: ${filenames.join(', ')}`,
    '',
    `${senderName} · ${organizationName}`,
    `Reply to this email to reach ${senderName} at ${senderEmail}.`,
  ].join('\n')

  return { html, text }
}
