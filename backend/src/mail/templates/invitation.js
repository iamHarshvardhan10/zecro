import env from '../../config/env.js'

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const invitationEmail = ({ organizationName, inviterName, roleName, inviteUrl, expiresAt }) => {
  const app = env.APP_NAME
  const expires = expiresAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
  const subject = `${inviterName} invited you to join ${organizationName} on ${app}`

  const text = [
    `${inviterName} has invited you to join ${organizationName} on ${app} as ${roleName}.`,
    '',
    `Accept the invitation: ${inviteUrl}`,
    '',
    `This link expires on ${expires}. If you weren't expecting this, you can ignore this email.`,
  ].join('\n')

  const org = escapeHtml(organizationName)
  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px;">
          <tr><td>
            <p style="margin:0 0 24px;font-size:20px;font-weight:700;">${escapeHtml(app)}</p>
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">Join ${org}</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b5563;">
              <strong>${escapeHtml(inviterName)}</strong> has invited you to join <strong>${org}</strong>
              as <strong>${escapeHtml(roleName)}</strong>.
            </p>
            <a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:#6d28d9;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">Accept invitation</a>
            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#6b7280;">
              Or paste this link into your browser:<br />
              <a href="${escapeHtml(inviteUrl)}" style="color:#6d28d9;word-break:break-all;">${escapeHtml(inviteUrl)}</a>
            </p>
            <p style="margin:24px 0 0;font-size:13px;color:#9ca3af;">
              This invitation expires on ${expires}. If you weren't expecting it, you can ignore this email.
            </p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  return { subject, html, text }
}
