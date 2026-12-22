import ApiError from '../utils/ApiError.js'

// The stock engine: every change to a stock quantity goes through move(), inside a transaction.
//
// Each call first locks the item's row (SELECT … FOR UPDATE), so two changes to the same item run one
// after the other and quantities, batches and the moving average cost stay consistent. It then
// updates the location's quantity (InventoryStock), the batch's quantity for batch-tracked items, and
// writes one StockMovement per batch touched (the ledger), each with the balance after it.
//
// Batch-tracked items:
//   in  (delta > 0)  needs a batch number; the batch is created at the location if new.
//   out (delta < 0)  takes from the given batch, or else from the batches that expire first (FEFO).
// Stock can never go below zero, at a location or in a batch.

export const QTY_EPSILON = 1e-9
export const round3 = (n) => Math.round(n * 1000) / 1000
const num = (d) => (d == null ? 0 : Number(d))
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null)
const describe = (n, unit) => `${round3(n)} ${unit}`

/** Locks an item for the rest of the transaction and returns it (or 404s). */
export const lockItem = async (tx, organizationId, itemId) => {
  await tx.$queryRaw`SELECT id FROM "InventoryItem" WHERE id = ${itemId} FOR UPDATE`
  const item = await tx.inventoryItem.findFirst({ where: { id: itemId, organizationId } })
  if (!item) throw new ApiError(404, 'Item not found')
  return item
}

/** Total quantity of an item across all locations. */
export const itemTotal = async (tx, itemId) => {
  const agg = await tx.inventoryStock.aggregate({ where: { itemId }, _sum: { quantity: true } })
  return num(agg._sum.quantity)
}

const stockAt = async (tx, itemId, locationId) =>
  num((await tx.inventoryStock.findUnique({ where: { itemId_locationId: { itemId, locationId } } }))?.quantity)

const changeStock = async (tx, itemId, locationId, delta) => {
  const row = await tx.inventoryStock.upsert({
    where: { itemId_locationId: { itemId, locationId } },
    create: { itemId, locationId, quantity: 0 },
    update: {},
  })
  const next = round3(num(row.quantity) + delta)
  if (next < -QTY_EPSILON) throw new ApiError(400, 'Not enough stock at this location')
  await tx.inventoryStock.update({ where: { id: row.id }, data: { quantity: Math.max(0, next) } })
  return Math.max(0, next)
}

/**
 * Applies one change to an item's stock at a location. The item must already be locked (lockItem).
 *
 * @param ctx   { organizationId, userId }
 * @param item  the locked item
 * @param op    { locationId, delta, type, unitCost?, batchId?, batchNo?, expiryDate?, reference?, note?,
 *               transferId?, purchaseOrderId? }
 * @returns     the movements written: [{ id, batchId, batchNo, expiryDate, quantity, unitCost }]
 */
export const move = async (tx, ctx, item, op) => {
  if (item.kind !== 'stock') throw new ApiError(400, `${item.name} is an asset: add or remove its units on the Assets tab`)
  const delta = round3(op.delta)
  if (Math.abs(delta) < QTY_EPSILON) throw new ApiError(400, 'Enter a quantity')

  const base = {
    organizationId: ctx.organizationId,
    itemId: item.id,
    locationId: op.locationId,
    type: op.type,
    reference: op.reference ?? null,
    note: op.note ?? null,
    transferId: op.transferId ?? null,
    purchaseOrderId: op.purchaseOrderId ?? null,
    createdById: ctx.userId ?? null,
  }

  // Moving average cost: only stock coming in at a known cost changes it.
  if (delta > 0 && op.unitCost != null && op.type !== 'transfer_in') {
    const before = await itemTotal(tx, item.id)
    const avg = before + delta > QTY_EPSILON ? (before * num(item.avgCost) + delta * Number(op.unitCost)) / (before + delta) : Number(op.unitCost)
    await tx.inventoryItem.update({ where: { id: item.id }, data: { avgCost: Math.max(0, avg) } })
    item.avgCost = avg
  }
  const unitCost = op.unitCost != null ? Number(op.unitCost) : num(item.avgCost)

  if (!item.trackBatches) {
    if (delta < 0) {
      const have = await stockAt(tx, item.id, op.locationId)
      if (have + delta < -QTY_EPSILON) {
        throw new ApiError(400, `Only ${describe(have, item.unit)} of ${item.name} at this location`)
      }
    }
    const balanceAfter = await changeStock(tx, item.id, op.locationId, delta)
    const m = await tx.stockMovement.create({ data: { ...base, quantity: delta, unitCost, balanceAfter } })
    return [{ id: m.id, batchId: null, batchNo: null, expiryDate: null, quantity: delta, unitCost }]
  }

  // ---- Batch-tracked ----
  const parts = [] // [{ batch, qty }]
  if (delta > 0) {
    let batch = op.batchId ? await tx.inventoryBatch.findFirst({ where: { id: op.batchId, itemId: item.id } }) : null
    if (op.batchId && !batch) throw new ApiError(404, 'Batch not found')
    if (batch && batch.locationId !== op.locationId) {
      // Same batch number at another location (e.g. a transfer): find or make it here.
      op = { ...op, batchNo: batch.batchNo, expiryDate: op.expiryDate ?? batch.expiryDate?.toISOString().slice(0, 10) }
      batch = null
    }
    if (!batch) {
      const batchNo = op.batchNo?.trim()
      if (!batchNo) throw new ApiError(400, `${item.name} is tracked in batches: enter the batch number`)
      batch = await tx.inventoryBatch.upsert({
        where: { itemId_locationId_batchNo: { itemId: item.id, locationId: op.locationId, batchNo } },
        create: { itemId: item.id, locationId: op.locationId, batchNo, expiryDate: toDbDate(op.expiryDate), unitCost },
        update: op.expiryDate ? { expiryDate: toDbDate(op.expiryDate) } : {},
      })
    }
    // Batch cost: weighted by what's already in it.
    const had = num(batch.quantity)
    const cost = had + delta > QTY_EPSILON ? (had * num(batch.unitCost) + delta * unitCost) / (had + delta) : unitCost
    await tx.inventoryBatch.update({ where: { id: batch.id }, data: { quantity: round3(had + delta), unitCost: cost } })
    parts.push({ batch, qty: delta })
  } else {
    let need = -delta
    const batches = op.batchId
      ? await tx.inventoryBatch.findMany({ where: { id: op.batchId, itemId: item.id, locationId: op.locationId } })
      : await tx.inventoryBatch.findMany({
          where: { itemId: item.id, locationId: op.locationId, quantity: { gt: 0 } },
          orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
        })
    if (op.batchId && !batches.length) throw new ApiError(404, 'That batch isn’t at this location')
    const available = batches.reduce((s, b) => s + num(b.quantity), 0)
    if (available + QTY_EPSILON < need) {
      throw new ApiError(
        400,
        op.batchId
          ? `Only ${describe(available, item.unit)} left in batch ${batches[0].batchNo}`
          : `Only ${describe(available, item.unit)} of ${item.name} at this location`,
      )
    }
    for (const batch of batches) {
      if (need < QTY_EPSILON) break
      const take = Math.min(num(batch.quantity), need)
      if (take < QTY_EPSILON) continue
      await tx.inventoryBatch.update({ where: { id: batch.id }, data: { quantity: round3(num(batch.quantity) - take) } })
      parts.push({ batch, qty: -round3(take) })
      need = round3(need - take)
    }
  }

  const written = []
  for (const { batch, qty } of parts) {
    const balanceAfter = await changeStock(tx, item.id, op.locationId, qty)
    const cost = qty < 0 ? num(batch.unitCost) : unitCost
    const m = await tx.stockMovement.create({ data: { ...base, batchId: batch.id, quantity: qty, unitCost: cost, balanceAfter } })
    written.push({
      id: m.id,
      batchId: batch.id,
      batchNo: batch.batchNo,
      expiryDate: batch.expiryDate ? batch.expiryDate.toISOString().slice(0, 10) : null,
      quantity: qty,
      unitCost: cost,
    })
  }
  return written
}
