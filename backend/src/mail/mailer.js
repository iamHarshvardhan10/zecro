import nodemailer from 'nodemailer'
import env from '../config/env.js'
import { recordError } from '../services/systemError.service.js'

export const isMailConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)

const transporter = isMailConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : null

// The address part of MAIL_FROM ("Zecroo <no-reply@x.com>" → "no-reply@x.com").
const fromAddress = /<([^>]+)>/.exec(env.MAIL_FROM)?.[1] ?? env.MAIL_FROM.trim()

// Sends an email. Without SMTP settings it logs the email instead (development).
// Never throws: returns true if the email was handed to the SMTP server.
// replyTo (optional): where replies go, e.g. the employee who asked for leave.
// icalEvent (optional): { method, filename, content } — a calendar invite that mail apps offer to
// add to the calendar (Gmail, Outlook, Apple Mail).
// fromName (optional): display name instead of MAIL_FROM's, e.g. the organization sending a document
// (the address stays MAIL_FROM's, so SPF/DKIM still pass).
// cc (optional) and attachments (optional): [{ filename, content: Buffer, contentType }].
export const sendMail = async ({ to, cc, subject, html, text, replyTo, icalEvent, fromName, attachments }) => {
  if (!transporter) {
    const files = attachments?.length ? `\n  Attachments: ${attachments.map((a) => a.filename).join(', ')}` : ''
    console.log(`\n[mail] SMTP not configured — email not sent.\n  To: ${to}${cc?.length ? `\n  Cc: ${cc}` : ''}\n  Subject: ${subject}${files}\n${text}\n`)
    return false
  }
  try {
    await transporter.sendMail({
      from: fromName ? { name: fromName, address: fromAddress } : env.MAIL_FROM,
      to,
      subject,
      html,
      text,
      ...(cc?.length ? { cc } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(icalEvent ? { icalEvent } : {}),
      ...(attachments?.length ? { attachments } : {}),
    })
    return true
  } catch (err) {
    console.error(`[mail] Failed to send "${subject}" to ${to}:`, err.message)
    recordError('email', 'SMTP', err)
    return false
  }
}
