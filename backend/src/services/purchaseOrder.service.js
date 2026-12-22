import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { documentEmail } from '../mail/templates/document.js'
import ApiError from '../utils/ApiError.js'
import { DEFAULT_PAGE } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import { renderPdf } from './documentRender.service.js'
import { activeLocation, findSupplier, loadSettings, nextNumber } from './inventory.service.js'
import { checkLowStock } from './inventoryAlerts.js'
import { QTY_EPSILON, lockItem, move, round3 } from './inventoryStock.js'
import { amountInWords, money } from './payrollCalc.js'

// Purchase orders.
//
//   draft → sent (emailed to the supplier as a PDF, or marked sent) → partially_received → received
//   draft / sent / partially_received → cancelled (what was received stays in stock)
//
// Lines can be edited while nothing has been received; after that only quantities can be raised (or
// lowered to what was received). Receiving adds stock at the PO's location (po_receipt movements,
// valued at the line's cost), or creates asset units for asset items (with serial numbers if given).

const num = (d) => (d == null ? 0 : Number(d))
const round2 = (n) => Math.round(n * 100) / 100
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null)
const OPEN = ['sent', 'partially_received']

const include = {
  supplier: true,
  location: { select: { id: true, name: true, address: true } },
  createdBy: { select: { id: true, name: true } },
  lines: {
    include: { item: { select: { id: true, name: true, sku: true, unit: true, hsnCode: true, kind: true, trackBatches: true } } },
    orderBy: { position: 'asc' },
  },
}

const lineAmounts = (l) => {
  const base = round2(num(l.quantity) * num(l.unitCost))
  const tax = round2((base * num(l.gstRate)) / 100)
  return { base, tax, total: round2(base + tax) }
}

const totals = (lines) => {
  const sums = lines.map(lineAmounts)
  const subtotal = round2(sums.reduce((s, x) => s + x.base, 0))
  const taxTotal = round2(sums.reduce((s, x) => s + x.tax, 0))
  return { subtotal, taxTotal, total: round2(subtotal + taxTotal) }
}

const poOut = (p) => ({
  id: p.id,
  number: p.number,
  status: p.status,
  supplier: {
    id: p.supplier.id,
    name: p.supplier.name,
    email: p.supplier.email,
    contactName: p.supplier.contactName,
    gstin: p.supplier.gstin,
    address: p.supplier.address,
    phone: p.supplier.phone,
    paymentTerms: p.supplier.paymentTerms,
  },
  location: p.location,
  orderDate: isoDate(p.orderDate),
  expectedDate: isoDate(p.expectedDate),
  notes: p.notes,
  subtotal: num(p.subtotal),
  taxTotal: num(p.taxTotal),
  total: num(p.total),
  sentAt: p.sentAt,
  createdBy: p.createdBy,
  createdAt: p.createdAt,
  lines: p.lines.map((l) => ({
    id: l.id,
    item: l.item,
    description: l.description,
    quantity: round3(num(l.quantity)),
    receivedQty: round3(num(l.receivedQty)),
    unitCost: num(l.unitCost),
    gstRate: num(l.gstRate),
    ...lineAmounts(l),
  })),
  received: p.lines.length ? round2(p.lines.reduce((s, l) => s + Math.min(1, num(l.receivedQty) / Math.max(num(l.quantity), QTY_EPSILON)), 0) / p.lines.length * 100) : 0,
  overdue: OPEN.includes(p.status) && !!p.expectedDate && p.expectedDate.getTime() < Date.now() - 24 * 60 * 60 * 1000,
})

export const list = async (req, { status }) => {
  const rows = await prisma.purchaseOrder.findMany({
    where: { organizationId: req.orgId, ...(status ? { status } : {}) },
    include,
    orderBy: { createdAt: 'desc' },
  })
  return rows.map(poOut)
}

const find = async (organizationId, id, db = prisma) => {
  const po = await db.purchaseOrder.findFirst({ where: { id, organizationId }, include })
  if (!po) throw new ApiError(404, 'Purchase order not found')
  return po
}

export const get = async (req, id) => poOut(await find(req.orgId, id))

const checkLines = async (organizationId, lines, db) => {
  const items = await db.inventoryItem.findMany({ where: { organizationId, id: { in: lines.map((l) => l.itemId) } } })
  for (const line of lines) {
    const item = items.find((i) => i.id === line.itemId)
    if (!item) throw new ApiError(400, 'An item on this order no longer exists')
    if (item.kind === 'asset' && !Number.isInteger(line.quantity)) throw new ApiError(400, `${item.name} is an asset: order whole units`)
  }
  return items
}

export const create = async (req, data) => {
  await findSupplier(req.orgId, data.supplierId)
  await activeLocation(req.orgId, data.locationId)
  const po = await prisma.$transaction(async (tx) => {
    const items = await checkLines(req.orgId, data.lines, tx)
    const lines = data.lines.map((l, i) => {
      const item = items.find((x) => x.id === l.itemId)
      return {
        itemId: l.itemId,
        description: l.description ?? null,
        quantity: l.quantity,
        unitCost: l.unitCost ?? num(item.costPrice),
        gstRate: l.gstRate ?? num(item.gstRate),
        position: i,
      }
    })
    const number = await nextNumber(tx, req.orgId, 'po')
    return tx.purchaseOrder.create({
      data: {
        organizationId: req.orgId,
        number,
        supplierId: data.supplierId,
        locationId: data.locationId,
        orderDate: toDbDate(data.orderDate),
        expectedDate: toDbDate(data.expectedDate),
        notes: data.notes ?? null,
        createdById: req.user.id,
        ...totals(lines),
        lines: { create: lines },
      },
    })
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'created purchase order', target: po.number })
  return get(req, po.id)
}

export const update = async (req, id, data) => {
  const current = await find(req.orgId, id)
  if (!['draft', 'sent', 'partially_received'].includes(current.status)) {
    throw new ApiError(409, `This purchase order is ${current.status.replace('_', ' ')} and can’t be changed`)
  }
  if (data.supplierId) await findSupplier(req.orgId, data.supplierId)
  const anyReceived = current.lines.some((l) => num(l.receivedQty) > 0)
  if (data.locationId && data.locationId !== current.locationId) {
    if (anyReceived) throw new ApiError(400, 'Stock has already been received at the current location')
    await activeLocation(req.orgId, data.locationId)
  }

  await prisma.$transaction(async (tx) => {
    let lineData
    if (data.lines) {
      const items = await checkLines(req.orgId, data.lines, tx)
      // Received lines must stay, with at least what was received.
      for (const old of current.lines.filter((l) => num(l.receivedQty) > 0)) {
        const kept = data.lines.find((l) => l.id === old.id)
        if (!kept) throw new ApiError(400, `${old.item.name} was partly received and can’t be removed`)
        if (kept.itemId !== old.itemId) throw new ApiError(400, `${old.item.name} was partly received and can’t be swapped for another item`)
        if (kept.quantity + QTY_EPSILON < num(old.receivedQty)) {
          throw new ApiError(400, `${old.item.name}: ${round3(num(old.receivedQty))} already received, so order at least that`)
        }
      }
      lineData = data.lines.map((l, i) => {
        const item = items.find((x) => x.id === l.itemId)
        const old = current.lines.find((x) => x.id === l.id)
        return {
          id: old?.id,
          itemId: l.itemId,
          description: l.description ?? null,
          quantity: l.quantity,
          receivedQty: old ? num(old.receivedQty) : 0,
          unitCost: l.unitCost ?? num(item.costPrice),
          gstRate: l.gstRate ?? num(item.gstRate),
          position: i,
        }
      })
      const keep = lineData.filter((l) => l.id).map((l) => l.id)
      await tx.purchaseOrderLine.deleteMany({ where: { purchaseOrderId: id, id: { notIn: keep } } })
      for (const { id: lineId, ...l } of lineData) {
        if (lineId) await tx.purchaseOrderLine.update({ where: { id: lineId }, data: l })
        else await tx.purchaseOrderLine.create({ data: { ...l, purchaseOrderId: id } })
      }
    }
    const lines = lineData ?? current.lines
    await tx.purchaseOrder.update({
      where: { id },
      data: {
        ...(data.supplierId ? { supplierId: data.supplierId } : {}),
        ...(data.locationId ? { locationId: data.locationId } : {}),
        ...(data.orderDate ? { orderDate: toDbDate(data.orderDate) } : {}),
        ...(data.expectedDate !== undefined ? { expectedDate: toDbDate(data.expectedDate) } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...totals(lines),
        ...(data.lines ? { status: statusFor(current.status, lines) } : {}),
      },
    })
  })
  return get(req, id)
}

const statusFor = (status, lines) => {
  if (status === 'draft' || status === 'cancelled') return status
  const received = lines.filter((l) => num(l.receivedQty) > 0)
  if (!received.length) return 'sent'
  return lines.every((l) => num(l.receivedQty) + QTY_EPSILON >= num(l.quantity)) ? 'received' : 'partially_received'
}

export const remove = async (req, id) => {
  const po = await find(req.orgId, id)
  if (po.status !== 'draft') throw new ApiError(409, 'Only drafts can be deleted. Cancel the purchase order instead.')
  await prisma.purchaseOrder.delete({ where: { id } })
}

export const cancel = async (req, id) => {
  const po = await find(req.orgId, id)
  if (po.status === 'received' || po.status === 'cancelled') throw new ApiError(409, `This purchase order is already ${po.status}`)
  await prisma.purchaseOrder.update({ where: { id }, data: { status: 'cancelled' } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'cancelled purchase order', target: po.number })
  return get(req, id)
}

/** Marks a draft as sent without emailing it (sent by other means). */
export const markSent = async (req, id) => {
  const po = await find(req.orgId, id)
  if (po.status !== 'draft') throw new ApiError(409, 'This purchase order was already sent')
  await prisma.purchaseOrder.update({ where: { id }, data: { status: 'sent', sentAt: new Date() } })
  return get(req, id)
}

// ---------- Receiving ----------

/**
 * lines: [{ lineId, quantity, batchNo?, expiryDate?, serialNumbers?: string[] }]
 * Stock items go into stock at the PO's location; asset items become units (one per quantity).
 */
export const receive = async (req, id, { lines: received, reference, note }) => {
  const po = await find(req.orgId, id)
  if (!OPEN.includes(po.status)) {
    throw new ApiError(409, po.status === 'draft' ? 'Send the purchase order before receiving it' : `This purchase order is ${po.status.replace('_', ' ')}`)
  }
  const location = await activeLocation(req.orgId, po.locationId)
  const ctx = { organizationId: req.orgId, userId: req.user.id }
  const touched = []

  await prisma.$transaction(
    async (tx) => {
      for (const r of received.filter((x) => x.quantity > 0)) {
        const line = po.lines.find((l) => l.id === r.lineId)
        if (!line) throw new ApiError(400, 'A line on this delivery isn’t on the purchase order')
        const outstanding = round3(num(line.quantity) - num(line.receivedQty))
        if (r.quantity > outstanding + QTY_EPSILON) {
          throw new ApiError(400, `${line.item.name}: only ${outstanding} ${line.item.unit} still to receive`)
        }
        const item = await lockItem(tx, req.orgId, line.itemId)
        if (item.kind === 'asset') {
          if (!Number.isInteger(r.quantity)) throw new ApiError(400, `${item.name} is an asset: receive whole units`)
          const serials = (r.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean)
          if (serials.length > r.quantity) throw new ApiError(400, `${item.name}: more serial numbers than units received`)
          for (let n = 0; n < r.quantity; n++) {
            const assetTag = await nextNumber(tx, req.orgId, 'asset')
            const asset = await tx.inventoryAsset.create({
              data: {
                organizationId: req.orgId,
                itemId: item.id,
                assetTag,
                serialNumber: serials[n] ?? null,
                status: 'available',
                condition: 'new',
                locationId: location.id,
                purchaseDate: new Date(new Date().toISOString().slice(0, 10)),
                purchaseCost: num(line.unitCost),
                purchaseOrderId: po.id,
              },
            })
            await tx.assetEvent.create({
              data: { assetId: asset.id, type: 'created', byId: req.user.id, condition: 'new', note: `Received on ${po.number}` },
            })
          }
        } else {
          await move(tx, ctx, item, {
            locationId: location.id,
            delta: r.quantity,
            type: 'po_receipt',
            unitCost: num(line.unitCost),
            batchNo: r.batchNo,
            expiryDate: r.expiryDate,
            reference: reference ?? po.number,
            note,
            purchaseOrderId: po.id,
          })
          touched.push(item.id)
        }
        await tx.purchaseOrderLine.update({ where: { id: line.id }, data: { receivedQty: round3(num(line.receivedQty) + r.quantity) } })
        line.receivedQty = round3(num(line.receivedQty) + r.quantity)
        // The latest price paid becomes the item's default purchase price.
        await tx.inventoryItem.update({ where: { id: item.id }, data: { costPrice: num(line.unitCost) } })
      }
      await tx.purchaseOrder.update({ where: { id }, data: { status: statusFor(po.status, po.lines) } })
    },
    { timeout: 60000 },
  )
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'received stock on', target: po.number })
  checkLowStock(req.orgId, touched)
  return get(req, id)
}

// ---------- PDF and email ----------

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const lines = (s) => esc(s).replace(/\r?\n/g, '<br />')
const longDate = (d) => (d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—')
const right = (html, bold) => `<p style="text-align: right">${bold ? `<strong>${html}</strong>` : html}</p>`

const poHtml = (po, org, settings) => {
  const rows = po.lines
    .map((l, i) => {
      const a = lineAmounts(l)
      const name = `<strong>${esc(l.item.name)}</strong><br /><span style="color:#666;font-size:9pt">${esc(l.item.sku)}${l.item.hsnCode ? ` · HSN ${esc(l.item.hsnCode)}` : ''}${l.description ? `<br />${esc(l.description)}` : ''}</span>`
      return `<tr><td><p>${i + 1}</p></td><td><p>${name}</p></td><td>${right(`${round3(num(l.quantity))} ${esc(l.item.unit)}`)}</td><td>${right(money(num(l.unitCost)))}</td><td>${right(`${num(l.gstRate)}%`)}</td><td>${right(money(a.base))}</td></tr>`
    })
    .join('')

  // GST by rate, as suppliers' invoices show it.
  const byRate = new Map()
  for (const l of po.lines) {
    const a = lineAmounts(l)
    byRate.set(num(l.gstRate), round2((byRate.get(num(l.gstRate)) ?? 0) + a.tax))
  }
  const taxRows = [...byRate.entries()]
    .filter(([, tax]) => tax > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([rate, tax]) => `<tr><td colspan="5">${right(`GST @ ${rate}%`)}</td><td>${right(money(tax))}</td></tr>`)
    .join('')
  const shade = 'background-color: #f3f3f3'
  // A heading never ends a page without its text; the signature stays in one piece.
  const keep = 'break-inside: avoid; page-break-inside: avoid'

  return `
<table style="border: none"><tbody><tr>
  <td style="border: none; width: 60%"><h1>${esc(org.name)}</h1>
    <p>${lines(org.address ?? '')}${org.phone ? `<br />${esc(org.phone)}` : ''}${settings.gstin ? `<br /><strong>GSTIN:</strong> ${esc(settings.gstin)}` : ''}</p></td>
  <td style="border: none"><h2 style="text-align: right">PURCHASE ORDER</h2>
    ${right(`<strong>${esc(po.number)}</strong>`)}
    ${right(`Date: ${longDate(po.orderDate)}`)}
    ${po.expectedDate ? right(`Expected by: ${longDate(po.expectedDate)}`) : ''}</td>
</tr></tbody></table>
<table><tbody><tr>
  <th><p>Supplier</p></th><th><p>Deliver to</p></th>
</tr><tr>
  <td><p><strong>${esc(po.supplier.name)}</strong>${po.supplier.contactName ? `<br />Attn: ${esc(po.supplier.contactName)}` : ''}${po.supplier.address ? `<br />${lines(po.supplier.address)}` : ''}${po.supplier.phone ? `<br />${esc(po.supplier.phone)}` : ''}${po.supplier.email ? `<br />${esc(po.supplier.email)}` : ''}${po.supplier.gstin ? `<br />GSTIN: ${esc(po.supplier.gstin)}` : ''}</p></td>
  <td><p><strong>${esc(org.name)} – ${esc(po.location.name)}</strong>${po.location.address ? `<br />${lines(po.location.address)}` : ''}</p>${po.supplier.paymentTerms ? `<p>Payment terms: ${esc(po.supplier.paymentTerms)}</p>` : ''}</td>
</tr></tbody></table>
<table><colgroup><col style="width: 6%" /><col style="width: 40%" /><col style="width: 14%" /><col style="width: 14%" /><col style="width: 10%" /><col style="width: 16%" /></colgroup><tbody>
  <tr><th><p>#</p></th><th><p>Item</p></th><th>${right('Qty')}</th><th>${right('Rate (₹)')}</th><th>${right('GST')}</th><th>${right('Amount (₹)')}</th></tr>
  ${rows}
  <tr><td colspan="5">${right('Subtotal')}</td><td>${right(money(num(po.subtotal)))}</td></tr>
  ${taxRows}
  <tr><td colspan="5" style="${shade}">${right('Total', true)}</td><td style="${shade}">${right(`₹${money(num(po.total))}`, true)}</td></tr>
</tbody></table>
<p><strong>Amount in words:</strong> Rupees ${esc(amountInWords(num(po.total)))} only</p>
${po.notes ? `<div style="${keep}"><h4>Notes</h4><p>${lines(po.notes)}</p></div>` : ''}
${settings.poTerms ? `<div style="${keep}"><h4>Terms &amp; conditions</h4><p>${lines(settings.poTerms)}</p></div>` : ''}
<div style="${keep}">
<p></p>
<p style="text-align: right">For <strong>${esc(org.name)}</strong></p>
<p></p>
<p style="text-align: right">Authorised signatory</p>
</div>`
}

const pdfOf = async (req, po) => {
  const [org, settings] = await Promise.all([
    prisma.organization.findUnique({ where: { id: req.orgId } }),
    loadSettings(req.orgId),
  ])
  const content = poHtml(po, org, settings)
  const footer = `<p style="text-align: center; font-size: 8pt; color: #888">${esc(po.number)} · Page <span data-field="page">1</span> of <span data-field="numpages">1</span></p>`
  const buffer = await renderPdf({ title: po.number, content, header: '', footer, page: DEFAULT_PAGE })
  return { filename: `${po.number}.pdf`, contentType: 'application/pdf', content: buffer }
}

export const pdf = async (req, id) => pdfOf(req, await find(req.orgId, id))

/** Emails the PO to the supplier as a PDF; a draft becomes sent. */
export const send = async (req, id, { to, cc, message }) => {
  const po = await find(req.orgId, id)
  if (po.status === 'cancelled') throw new ApiError(409, 'This purchase order was cancelled')
  const recipients = to?.length ? to : po.supplier.email ? [po.supplier.email] : []
  if (!recipients.length) throw new ApiError(400, `Add an email address for ${po.supplier.name}, or type one in`)

  const file = await pdfOf(req, po)
  const title = `Purchase order ${po.number}`
  const body =
    message ||
    `Dear ${po.supplier.contactName || po.supplier.name},\n\nPlease find attached our purchase order ${po.number}` +
      `${po.expectedDate ? `, to be delivered by ${longDate(po.expectedDate)}` : ''}. Kindly confirm receipt and the delivery date.\n\nRegards,\n${req.user.name}\n${req.org.name}`
  const email = documentEmail({
    organizationName: req.org.name,
    senderName: req.user.name,
    senderEmail: req.user.email,
    title,
    message: body,
    filenames: [file.filename],
  })
  const delivered = await sendMail({
    to: recipients.join(', '),
    cc,
    subject: `${title} · ${req.org.name}`,
    fromName: req.org.name,
    replyTo: req.user.email,
    attachments: [{ filename: file.filename, content: file.content, contentType: file.contentType }],
    ...email,
  })
  if (delivered && po.status === 'draft') {
    await prisma.purchaseOrder.update({ where: { id }, data: { status: 'sent', sentAt: new Date() } })
  } else if (delivered) {
    await prisma.purchaseOrder.update({ where: { id }, data: { sentAt: new Date() } })
  }
  if (delivered) logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'emailed purchase order', target: `${po.number} to ${po.supplier.name}` })
  return {
    delivered,
    message: delivered
      ? `Sent to ${recipients.join(', ')}`
      : 'The email could not be sent (email isn’t set up on the server). Download the PDF and send it yourself, then mark the order as sent.',
    purchaseOrder: await get(req, id),
  }
}
