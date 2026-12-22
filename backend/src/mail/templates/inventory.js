import env from '../../config/env.js'
import { COLORS, escapeHtml, layout } from './layout.js'

// Inventory alert emails, sent to members with inventory.manage (and any extra addresses in settings).

const inventoryUrl = (tab) => `${env.CLIENT_URL}/dashboard/inventory${tab ? `?tab=${tab}` : ''}`

const table = (head, rows) => {
  const th = (h, right) =>
    `<th align="${right ? 'right' : 'left'}" style="padding:8px 10px;font-size:12px;font-weight:500;color:${COLORS.inkSubtle};border-bottom:1px solid ${COLORS.border};">${escapeHtml(h)}</th>`
  const td = (v, right) =>
    `<td align="${right ? 'right' : 'left'}" style="padding:8px 10px;font-size:13px;line-height:18px;color:${COLORS.ink};border-bottom:1px solid ${COLORS.border};">${escapeHtml(v)}</td>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>${head.map((h, i) => th(h, i > 0)).join('')}</tr>
    ${rows.map((r) => `<tr>${r.map((v, i) => td(v, i > 0)).join('')}</tr>`).join('')}
  </table>`
}

/** items: [{ name, sku, unit, onHand, reorderLevel, reorderQty }] */
export const lowStockEmail = ({ organizationName, items }) => {
  const one = items.length === 1
  const heading = one ? `${items[0].name} is running low` : `${items.length} items are running low`
  const rows = items.map((i) => [`${i.name} (${i.sku})`, `${i.onHand} ${i.unit}`, `${i.reorderLevel} ${i.unit}`])
  const html = layout({
    organizationName,
    preheader: heading,
    badge: { label: 'Low stock', tone: 'amber' },
    heading,
    intro: 'Stock has fallen to or below the reorder level. Raise a purchase order to restock.',
    content: table(['Item', 'On hand', 'Reorder level'], rows),
    button: { label: 'Open inventory', url: inventoryUrl('items') },
    footer: 'You get this because you manage inventory. Turn off low-stock emails in Inventory → Settings.',
  })
  const text = [
    heading,
    '',
    ...items.map((i) => `- ${i.name} (${i.sku}): ${i.onHand} ${i.unit} on hand, reorder at ${i.reorderLevel} ${i.unit}`),
    '',
    `Open inventory: ${inventoryUrl('items')}`,
  ].join('\n')
  return { subject: `Low stock: ${one ? items[0].name : `${items.length} items`} · ${organizationName}`, html, text }
}

/** batches: [{ itemName, sku, batchNo, location, quantity, unit, expiryDate, daysLeft }] */
export const expiryEmail = ({ organizationName, batches }) => {
  const expired = batches.filter((b) => b.daysLeft < 0).length
  const heading = `${batches.length} batch${batches.length === 1 ? '' : 'es'} ${expired === batches.length ? 'expired' : 'expiring soon'}`
  const when = (b) => (b.daysLeft < 0 ? `expired ${b.expiryDate}` : b.daysLeft === 0 ? 'today' : `${b.expiryDate} (${b.daysLeft}d)`)
  const rows = batches.map((b) => [`${b.itemName} · ${b.batchNo}`, b.location, `${b.quantity} ${b.unit}`, when(b)])
  const html = layout({
    organizationName,
    preheader: heading,
    badge: { label: 'Expiry', tone: 'red' },
    heading,
    intro: 'Use these batches first, or write them off before they go out of date.',
    content: table(['Batch', 'Location', 'Quantity', 'Expires'], rows),
    button: { label: 'See batches', url: inventoryUrl() },
    footer: 'You get this because you manage inventory. Change how early you are warned in Inventory → Settings.',
  })
  const text = [heading, '', ...batches.map((b) => `- ${b.itemName} batch ${b.batchNo} at ${b.location}: ${b.quantity} ${b.unit}, ${when(b)}`)].join('\n')
  return { subject: `${heading} · ${organizationName}`, html, text }
}
