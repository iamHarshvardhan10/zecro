import { COLORS, escapeHtml, multiline } from './layout.js'

// Emails to clients about invoices. They carry the organization's name (not Zecroo's), the amounts,
// and how to pay (bank / UPI), with the PDF(s) attached.
//   invoiceEmail     a new invoice
//   reminderEmail    an overdue invoice
//   statementEmail   all of a client's open invoices, with the statement PDF

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

const bankBlock = (bank) => {
  const rows = [
    ['Account name', bank?.accountName],
    ['Bank', [bank?.bankName, bank?.branch].filter(Boolean).join(', ')],
    ['Account no.', bank?.accountNumber],
    ['IFSC', bank?.ifsc],
    ['UPI', bank?.upiId],
  ].filter(([, v]) => v)
  if (!rows.length) return { html: '', text: '' }
  return {
    html: `<tr><td style="padding:4px 28px 12px;"><p style="margin:0 0 6px;font-size:12px;color:${COLORS.inkSubtle};">How to pay</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:13px;line-height:20px;color:${COLORS.ink};">
      ${rows.map(([k, v]) => `<tr><td style="padding-right:14px;color:${COLORS.inkMuted};">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join('')}
      </table></td></tr>`,
    text: ['How to pay:', ...rows.map(([k, v]) => `  ${k}: ${v}`)].join('\n'),
  }
}

const card = ({ organizationName, kicker, heading, message, stats, bank, button, footnote, senderName, senderEmail }) => {
  const b = bankBlock(bank)
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light only" /><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.surface};font-family:${FONT};color:${COLORS.ink};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${COLORS.white};border:1px solid ${COLORS.border};border-radius:20px;border-collapse:separate;">
  <tr><td style="padding:28px 28px 8px;">
    <p style="margin:0;font-size:13px;color:${COLORS.inkSubtle};">${escapeHtml(organizationName)} · ${escapeHtml(kicker)}</p>
    <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;line-height:1.3;">${escapeHtml(heading)}</h1>
  </td></tr>
  <tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;">${multiline(message)}</td></tr>
  <tr><td style="padding:12px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};border-radius:14px;border-collapse:separate;"><tr>
    ${stats.map(([k, v]) => `<td style="padding:14px 18px;font-size:13px;color:${COLORS.inkMuted};">${escapeHtml(k)}<br /><span style="font-size:17px;font-weight:600;color:${COLORS.ink};">${escapeHtml(v)}</span></td>`).join('')}
    </tr></table>
  </td></tr>
  ${b.html}
  ${button ? `<tr><td style="padding:4px 28px 12px;"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:${COLORS.ink};color:${COLORS.white};text-decoration:none;font-weight:500;font-size:15px;line-height:24px;padding:10px 22px;border-radius:999px;">${escapeHtml(button.label)}</a></td></tr>` : ''}
  ${footnote ? `<tr><td style="padding:0 28px 12px;font-size:12px;line-height:1.6;color:${COLORS.inkSubtle};">${escapeHtml(footnote)}</td></tr>` : ''}
  <tr><td style="padding:16px 28px 24px;border-top:1px solid ${COLORS.border};font-size:13px;line-height:1.6;color:${COLORS.inkMuted};">
    ${escapeHtml(senderName)} · ${escapeHtml(organizationName)}<br />Reply to this email to reach us at <a href="mailto:${escapeHtml(senderEmail)}" style="color:${COLORS.ink};">${escapeHtml(senderEmail)}</a>.
  </td></tr>
</table></td></tr></table></body></html>`
}

export const invoiceEmail = ({ organizationName, senderName, senderEmail, number, title, total, balance, dueDate, message, link, bank, filename }) => ({
  html: card({
    organizationName,
    kicker: `Invoice ${number}`,
    heading: title ? `Invoice for ${title}` : `Invoice ${number}`,
    message,
    stats: [['Amount', money(total)], ['Due', dueDate], ...(balance < total ? [['Balance', money(balance)]] : [])],
    bank,
    button: { label: 'View invoice', url: link },
    footnote: `The PDF (${filename}) is attached. Please quote ${number} with your payment.`,
    senderName,
    senderEmail,
  }),
  text: [message, '', `Invoice ${number}: ${money(total)}, due ${dueDate}`, bankBlock(bank).text, '', `View: ${link}`, `Please quote ${number} with your payment.`].join('\n'),
})

export const reminderEmail = ({ organizationName, senderName, senderEmail, number, balance, dueDate, daysOverdue, link, bank, filename }) => {
  const message = `Hello,\n\nThis is a friendly reminder that invoice ${number} for ${money(balance)} was due on ${dueDate} (${daysOverdue} day${daysOverdue === 1 ? '' : 's'} ago). If you’ve already paid, thank you, and please ignore this email or reply with the payment details.`
  return {
    subject: `Reminder: invoice ${number} is overdue · ${organizationName}`,
    html: card({
      organizationName,
      kicker: `Invoice ${number}`,
      heading: `Payment reminder`,
      message,
      stats: [['Due', money(balance)], ['Was due on', dueDate]],
      bank,
      button: { label: 'View invoice', url: link },
      footnote: `The invoice (${filename}) is attached again for convenience.`,
      senderName,
      senderEmail,
    }),
    text: [message, '', bankBlock(bank).text, '', `View: ${link}`].join('\n'),
  }
}

export const statementEmail = ({ organizationName, senderName, senderEmail, clientName, outstanding, overdue, count, message, bank }) => ({
  html: card({
    organizationName,
    kicker: 'Statement of account',
    heading: `Your account with ${organizationName}`,
    message,
    stats: [['Outstanding', money(outstanding)], ['Overdue', money(overdue)], ['Open invoices', String(count)]],
    bank,
    footnote: `The statement for ${clientName} and the open invoices are attached as PDFs.`,
    senderName,
    senderEmail,
  }),
  text: [message, '', `Outstanding: ${money(outstanding)} (overdue ${money(overdue)}), ${count} open invoice${count === 1 ? '' : 's'}`, bankBlock(bank).text].join('\n'),
})
