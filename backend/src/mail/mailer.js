import nodemailer from 'nodemailer'
import env from '../config/env.js'

export const isMailConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)

const transporter = isMailConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null

// Sends an email. Without SMTP settings it logs the email instead (development).
// Never throws: returns true if the email was handed to the SMTP server.
// replyTo (optional): where replies go, e.g. the employee who asked for leave.
export const sendMail = async ({ to, subject, html, text, replyTo }) => {
  if (!transporter) {
    console.log(`\n[mail] SMTP not configured — email not sent.\n  To: ${to}\n  Subject: ${subject}\n${text}\n`)
    return false
  }
  try {
    await transporter.sendMail({ from: env.MAIL_FROM, to, subject, html, text, ...(replyTo ? { replyTo } : {}) })
    return true
  } catch (err) {
    console.error(`[mail] Failed to send "${subject}" to ${to}:`, err.message)
    return false
  }
}
