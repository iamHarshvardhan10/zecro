import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { expiryEmail, lowStockEmail } from '../mail/templates/inventory.js'
import { round3 } from './inventoryStock.js'
import { notifyPermission } from './notification.service.js'

// Low-stock and expiry emails.
//
// Low stock: after stock goes out, checkLowStock() looks at the items touched. An item at or below its
// reorder level (all locations together) is emailed once; the InventoryAlertLog row stops repeats and
// is removed when the item is restocked above the level, so the next dip is emailed again.
// Expiry: runExpiryAlerts() (the inventory job, hourly) emails batches with stock that expire within
// the organization's expiryAlertDays, once per batch.
//
// Recipients: active members whose role has inventory.manage (the Owner always has it), plus the
// extra addresses in InventorySettings.alertEmails.

const num = (d) => (d == null ? 0 : Number(d))

const settingsOf = (organizationId) =>
  prisma.inventorySettings.findUnique({ where: { organizationId } })

export const alertRecipients = async (organizationId, extra = []) => {
  const users = await prisma.user.findMany({
    where: { organizationId, isActive: true },
    select: { email: true, role: { select: { isSystem: true, permissions: true } } },
  })
  const managers = users.filter((u) => u.role.isSystem || u.role.permissions.includes('inventory.manage')).map((u) => u.email)
  return [...new Set([...managers, ...extra.map((e) => e.toLowerCase())])]
}

const sendAll = async (to, email) => (await Promise.all(to.map((address) => sendMail({ to: address, ...email })))).some(Boolean)

/** Emails items that have fallen to their reorder level. Never throws (runs after the response). */
export const checkLowStock = async (organizationId, itemIds) => {
  try {
    if (!itemIds.length) return
    const [settings, org, items] = await Promise.all([
      settingsOf(organizationId),
      prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
      prisma.inventoryItem.findMany({
        where: { organizationId, id: { in: [...new Set(itemIds)] }, kind: 'stock', reorderLevel: { not: null } },
        include: { stock: { select: { quantity: true } } },
      }),
    ])
    const low = []
    for (const item of items) {
      const onHand = round3(item.stock.reduce((s, r) => s + num(r.quantity), 0))
      const key = `low_stock:${item.id}`
      if (onHand > num(item.reorderLevel)) {
        await prisma.inventoryAlertLog.deleteMany({ where: { key } }) // restocked: arm the alert again
        continue
      }
      if (item.archived) continue
      try {
        await prisma.inventoryAlertLog.create({ data: { organizationId, kind: 'low_stock', itemId: item.id, key } })
      } catch (err) {
        if (err.code === 'P2002') continue // already emailed for this dip
        throw err
      }
      low.push({ name: item.name, sku: item.sku, unit: item.unit, onHand, reorderLevel: num(item.reorderLevel), reorderQty: num(item.reorderQty) })
    }
    if (!low.length) return
    notifyPermission(organizationId, 'inventory.manage', {
      kind: 'business',
      title: low.length === 1 ? `Low stock: ${low[0].name}` : `${low.length} items are low on stock`,
      body: low.length === 1 ? `${low[0].onHand} ${low[0].unit} left (reorder at ${low[0].reorderLevel})` : low.map((i) => i.name).join(', '),
      href: '/dashboard/inventory',
    })
    if (settings?.lowStockEmails === false) return
    const to = await alertRecipients(organizationId, settings?.alertEmails ?? [])
    if (to.length) await sendAll(to, lowStockEmail({ organizationName: org.name, items: low }))
  } catch (err) {
    console.error('[inventory] low-stock check failed:', err.message)
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Emails batches expiring soon, once each, for every organization. Returns how many were emailed. */
export const runExpiryAlerts = async (now = new Date()) => {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  // The longest warning any organization can choose (validation caps it at 365 days).
  const horizon = new Date(today.getTime() + 365 * DAY_MS)
  const batches = await prisma.inventoryBatch.findMany({
    where: { quantity: { gt: 0 }, expiryDate: { not: null, lte: horizon }, alerts: { none: {} } },
    include: {
      item: { select: { id: true, organizationId: true, name: true, sku: true, unit: true, archived: true } },
      location: { select: { name: true } },
    },
  })
  const byOrg = new Map()
  for (const b of batches) {
    if (b.item.archived) continue
    const list = byOrg.get(b.item.organizationId) ?? []
    list.push(b)
    byOrg.set(b.item.organizationId, list)
  }

  let emailed = 0
  for (const [organizationId, list] of byOrg) {
    const settings = await settingsOf(organizationId)
    const days = settings?.expiryAlertDays ?? 30
    const due = list
      .map((b) => ({ b, daysLeft: Math.round((b.expiryDate.getTime() - today.getTime()) / DAY_MS) }))
      .filter((x) => x.daysLeft <= days)
    if (!due.length) continue

    const logged = []
    for (const { b, daysLeft } of due) {
      try {
        await prisma.inventoryAlertLog.create({
          data: { organizationId, kind: 'expiry', itemId: b.item.id, batchId: b.id, key: `expiry:${b.id}` },
        })
        logged.push({ b, daysLeft })
      } catch (err) {
        if (err.code !== 'P2002') throw err
      }
    }
    if (!logged.length) continue

    const [org, to] = await Promise.all([
      prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
      alertRecipients(organizationId, settings?.alertEmails ?? []),
    ])
    if (!to.length) continue
    const ok = await sendAll(
      to,
      expiryEmail({
        organizationName: org.name,
        batches: logged
          .sort((x, y) => x.daysLeft - y.daysLeft)
          .map(({ b, daysLeft }) => ({
            itemName: b.item.name,
            sku: b.item.sku,
            batchNo: b.batchNo,
            location: b.location.name,
            quantity: round3(num(b.quantity)),
            unit: b.item.unit,
            expiryDate: b.expiryDate.toISOString().slice(0, 10),
            daysLeft,
          })),
      }),
    )
    if (ok) emailed += logged.length
  }
  return emailed
}
