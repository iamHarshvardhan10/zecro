import env from '../../config/env.js'
import { layout } from './layout.js'

export const invitationEmail = ({ organizationName, inviterName, roleName, inviteUrl, expiresAt }) => {
  const app = env.APP_NAME
  const expires = expiresAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
  const subject = `${inviterName} invited you to join ${organizationName} on ${app}`
  const intro = `${inviterName} has invited you to join ${organizationName} on ${app}. Accept to set up your account.`

  const text = [
    `${inviterName} has invited you to join ${organizationName} on ${app} as ${roleName}.`,
    '',
    `Accept the invitation: ${inviteUrl}`,
    '',
    `This link expires on ${expires}. If you weren't expecting this, you can ignore this email.`,
  ].join('\n')

  const html = layout({
    organizationName,
    preheader: `Join ${organizationName} on ${app} as ${roleName}`,
    badge: { label: 'Invitation', tone: 'purple' },
    heading: `Join ${organizationName}`,
    intro,
    rows: [
      ['Organization', organizationName],
      ['Invited by', inviterName],
      ['Your role', roleName],
      ['Expires', expires],
    ],
    button: { label: 'Accept invitation', url: inviteUrl },
    link: inviteUrl,
    footer: `If you weren't expecting this invitation, you can ignore this email.`,
  })

  return { subject, html, text }
}
