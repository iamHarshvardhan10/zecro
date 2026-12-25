import env from '../../config/env.js'
import { layout } from './layout.js'

export const passwordResetEmail = ({ organizationName, name, resetUrl, expiryMinutes }) => {
  const app = env.APP_NAME
  const intro = `Hi ${name.split(' ')[0]}, use the button below to choose a new password. The link works once, for ${expiryMinutes} minutes.`
  const footer = `If you didn't ask for this, you can ignore this email: your password stays the same.`
  return {
    subject: `Reset your ${app} password`,
    text: [intro.replace('button', 'link'), '', resetUrl, '', footer].join('\n'),
    html: layout({
      organizationName,
      preheader: `Choose a new ${app} password`,
      badge: { label: 'Password reset', tone: 'purple' },
      heading: 'Choose a new password',
      intro,
      button: { label: 'Reset password', url: resetUrl },
      link: resetUrl,
      footer,
    }),
  }
}

export const passwordChangedEmail = ({ organizationName, name, resetUrl }) => {
  const app = env.APP_NAME
  const intro = `Hi ${name.split(' ')[0]}, the password of your ${app} account was just changed, and other devices were signed out.`
  const warning = `If this wasn't you, reset your password right away and tell your organization's admin.`
  return {
    subject: `Your ${app} password was changed`,
    text: [intro, '', warning, resetUrl].join('\n'),
    html: layout({
      organizationName,
      preheader: `Your ${app} password was changed`,
      badge: { label: 'Security', tone: 'amber' },
      heading: 'Your password was changed',
      intro,
      body: warning,
      button: { label: 'Reset password', url: resetUrl },
    }),
  }
}
