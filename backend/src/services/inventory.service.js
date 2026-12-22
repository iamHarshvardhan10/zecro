import { randomUUID } from 'node:crypto'
import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { checkLowStock } from './inventoryAlerts.js'
import { QTY_EPSILON, lockItem, move, round3 } from './inventoryStock.js'

// Inventory: stock items counted per location, suppliers, the stock ledger, settings and CSV.
// Purchase orders live in purchaseOrder.service.js, assets in asset.service.js.
//
// Who can do what:
//   inventory.view    sees items, stock, movements, suppliers, purchase orders and assets
//   inventory.manage  changes all of it: items, stock in/out, transfers, counts, POs, assets, settings
//   every member      sees the assets assigned to them (My assets)

const num = (d) => (d == null ? 0 : Number(d))
const numOrNull = (d) => (d == null ? null : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const round2 = (n) => Math.round(n * 100) / 100
const DAY_MS = 24 * 60 * 60 * 1000

// ---------- Settings ----------

export const DEFAULT_SETTINGS = {
  lowStockEmails: true,
  alertEmails: [],
  expiryAlertDays: 30,
  poPrefix: 'PO-',
  nextPoNumber: 1,
  assetPrefix: 'AST-',
  nextAssetNumber: 1,
  gstin: null,
  poTerms: null,
}

const settingsOut = (s) => ({
  lowStockEmails: s.lowStockEmails,
  alertEmails: s.alertEmails,
  expiryAlertDays: s.expiryAlertDays,
  poPrefix: s.poPrefix,
  nextPoNumber: s.nextPoNumber,
  assetPrefix: s.assetPrefix,
  nextAssetNumber: s.nextAssetNumber,
  gstin: s.gstin,
  poTerms: s.poTerms,
})

export const loadSettings = async (organizationId, db = prisma) =>
  settingsOut((await db.inventorySettings.findUnique({ where: { organizationId } })) ?? DEFAULT_SETTINGS)

export const getSettings = (req) => loadSettings(req.orgId)

export const updateSettings = async (req, data) => {
  const row = await prisma.inventorySettings.upsert({
    where: { organizationId: req.orgId },
    create: { ...DEFAULT_SETTINGS, ...data, organizationId: req.orgId },
    update: data,
  })
  return settingsOut(row)
}

/** Takes the next number from a settings counter (PO or asset tag) inside a transaction. */
export const nextNumber = async (tx, organizationId, kind) => {
  const field = kind === 'po' ? 'nextPoNumber' : 'nextAssetNumber'
  const row = await tx.inventorySettings.upsert({
    where: { organizationId },
    create: { ...DEFAULT_SETTINGS, organizationId, [field]: 2 },
    update: { [field]: { increment: 1 } },
  })
  const n = row[field] - 1
  const prefix = kind === 'po' ? row.poPrefix : row.assetPrefix
  return `${prefix}${String(n).padStart(4, '0')}`
}

// ---------- Locations ----------

const locationOut = (l, counts) => ({
  id: l.id,
  name: l.name,
  code: l.code,
  address: l.address,
  isDefault: l.isDefault,
  archived: l.archived,
  ...(counts ?? {}),
})

export const listLocations = async (req) => {
  const [locations, stock, assets] = await Promise.all([
    prisma.inventoryLocation.findMany({ where: { organizationId: req.orgId }, orderBy: [{ archived: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }] }),
    prisma.inventoryStock.findMany({
      where: { location: { organizationId: req.orgId }, quantity: { gt: 0 } },
      select: { locationId: true, quantity: true, item: { select: { avgCost: true } } },
    }),
    prisma.inventoryAsset.groupBy({
      by: ['locationId'],
      where: { organizationId: req.orgId, status: { in: ['available', 'in_repair'] } },
      _count: true,
    }),
  ])
  return locations.map((l) => {
    const rows = stock.filter((s) => s.locationId === l.id)
    return locationOut(l, {
      itemCount: rows.length,
      stockValue: round2(rows.reduce((s, r) => s + num(r.quantity) * num(r.item.avgCost), 0)),
      assetCount: assets.find((a) => a.locationId === l.id)?._count ?? 0,
    })
  })
}

const findLocation = async (organizationId, id, db = prisma) => {
  const location = await db.inventoryLocation.findFirst({ where: { id, organizationId } })
  if (!location) throw new ApiError(404, 'Location not found')
  return location
}

export const activeLocation = async (organizationId, id, db = prisma) => {
  const location = await findLocation(organizationId, id, db)
  if (location.archived) throw new ApiError(400, `${location.name} is archived`)
  return location
}

export const createLocation = async (req, data) => {
  const count = await prisma.inventoryLocation.count({ where: { organizationId: req.orgId } })
  const isDefault = data.isDefault || count === 0
  const location = await prisma.$transaction(async (tx) => {
    if (isDefault) await tx.inventoryLocation.updateMany({ where: { organizationId: req.orgId }, data: { isDefault: false } })
    return tx.inventoryLocation.create({ data: { ...data, isDefault, organizationId: req.orgId } })
  })
  return locationOut(location)
}

export const updateLocation = async (req, id, data) => {
  const current = await findLocation(req.orgId, id)
  if (data.archived && current.isDefault) throw new ApiError(400, 'Make another location the default before archiving this one')
  const location = await prisma.$transaction(async (tx) => {
    if (data.isDefault) await tx.inventoryLocation.updateMany({ where: { organizationId: req.orgId }, data: { isDefault: false } })
    return tx.inventoryLocation.update({ where: { id }, data })
  })
  return locationOut(location)
}

/** Deletes an unused location; one with history can only be archived. */
export const removeLocation = async (req, id) => {
  const location = await findLocation(req.orgId, id)
  const [movements, assets, pos] = await Promise.all([
    prisma.stockMovement.count({ where: { locationId: id } }),
    prisma.inventoryAsset.count({ where: { locationId: id } }),
    prisma.purchaseOrder.count({ where: { locationId: id } }),
  ])
  if (movements || assets || pos) throw new ApiError(409, `${location.name} has stock history, assets or purchase orders. Archive it instead.`)
  if (location.isDefault) throw new ApiError(400, 'Make another location the default before deleting this one')
  await prisma.inventoryLocation.delete({ where: { id } })
}

// ---------- Suppliers ----------

const supplierOut = (s, extra) => ({
  id: s.id,
  name: s.name,
  contactName: s.contactName,
  email: s.email,
  phone: s.phone,
  gstin: s.gstin,
  address: s.address,
  paymentTerms: s.paymentTerms,
  notes: s.notes,
  archived: s.archived,
  ...(extra ?? {}),
})

export const listSuppliers = async (req) => {
  const [suppliers, items, pos] = await Promise.all([
    prisma.inventorySupplier.findMany({ where: { organizationId: req.orgId }, orderBy: [{ archived: 'asc' }, { name: 'asc' }] }),
    prisma.inventoryItem.groupBy({ by: ['preferredSupplierId'], where: { organizationId: req.orgId, archived: false }, _count: true }),
    prisma.purchaseOrder.groupBy({
      by: ['supplierId'],
      where: { organizationId: req.orgId, status: { in: ['sent', 'partially_received', 'received'] } },
      _sum: { total: true },
      _count: true,
    }),
  ])
  return suppliers.map((s) => {
    const p = pos.find((x) => x.supplierId === s.id)
    return supplierOut(s, {
      itemCount: items.find((i) => i.preferredSupplierId === s.id)?._count ?? 0,
      orderCount: p?._count ?? 0,
      orderedTotal: num(p?._sum.total),
    })
  })
}

export const findSupplier = async (organizationId, id, db = prisma) => {
  const supplier = await db.inventorySupplier.findFirst({ where: { id, organizationId } })
  if (!supplier) throw new ApiError(404, 'Supplier not found')
  return supplier
}

export const createSupplier = async (req, data) =>
  supplierOut(await prisma.inventorySupplier.create({ data: { ...data, organizationId: req.orgId } }))

export const updateSupplier = async (req, id, data) => {
  await findSupplier(req.orgId, id)
  return supplierOut(await prisma.inventorySupplier.update({ where: { id }, data }))
}

export const removeSupplier = async (req, id) => {
  const supplier = await findSupplier(req.orgId, id)
  if (await prisma.purchaseOrder.count({ where: { supplierId: id } })) {
    throw new ApiError(409, `${supplier.name} has purchase orders. Archive the supplier instead.`)
  }
  await prisma.inventorySupplier.delete({ where: { id } })
}

// ---------- Items ----------

/** Low / out / ok for a stock item by its total; null for assets and items without a reorder level. */
const stockStatus = (item, onHand) => {
  if (item.kind !== 'stock') return null
  if (onHand <= QTY_EPSILON) return 'out'
  if (item.reorderLevel != null && onHand <= num(item.reorderLevel)) return 'low'
  return 'ok'
}

const itemBase = (i) => ({
  id: i.id,
  kind: i.kind,
  sku: i.sku,
  name: i.name,
  category: i.category,
  unit: i.unit,
  description: i.description,
  hsnCode: i.hsnCode,
  gstRate: num(i.gstRate),
  costPrice: num(i.costPrice),
  sellingPrice: numOrNull(i.sellingPrice),
  avgCost: round2(num(i.avgCost)),
  reorderLevel: numOrNull(i.reorderLevel),
  reorderQty: numOrNull(i.reorderQty),
  trackBatches: i.trackBatches,
  preferredSupplier: i.preferredSupplier ? { id: i.preferredSupplier.id, name: i.preferredSupplier.name } : null,
  archived: i.archived,
  updatedAt: i.updatedAt,
})

const itemInclude = {
  preferredSupplier: { select: { id: true, name: true } },
  stock: { select: { locationId: true, quantity: true } },
}

const itemOut = (i, extra = {}) => {
  const byLocation = Object.fromEntries((i.stock ?? []).filter((s) => num(s.quantity) > QTY_EPSILON).map((s) => [s.locationId, round3(num(s.quantity))]))
  const onHand = round3(Object.values(byLocation).reduce((s, q) => s + q, 0))
  return {
    ...itemBase(i),
    onHand,
    byLocation,
    stockValue: round2(onHand * num(i.avgCost)),
    status: stockStatus(i, onHand),
    ...extra,
  }
}

export const listItems = async (req) => {
  const [items, assets, onOrder, expiring] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { organizationId: req.orgId }, include: itemInclude, orderBy: { name: 'asc' } }),
    prisma.inventoryAsset.groupBy({ by: ['itemId', 'status'], where: { organizationId: req.orgId }, _count: true }),
    openOrderQuantities(req.orgId),
    expiringBatchCounts(req.orgId),
  ])
  return items.map((i) => {
    const units = assets.filter((a) => a.itemId === i.id)
    const count = (s) => units.filter((u) => s.includes(u.status)).reduce((n, u) => n + u._count, 0)
    return itemOut(i, {
      onOrder: round3(onOrder.get(i.id) ?? 0),
      expiringBatches: expiring.get(i.id) ?? 0,
      ...(i.kind === 'asset'
        ? { assets: { total: count(['available', 'assigned', 'in_repair']), available: count(['available']), assigned: count(['assigned']) } }
        : {}),
    })
  })
}

/** Quantity still to arrive per item on purchase orders that are sent or partly received. */
const openOrderQuantities = async (organizationId, itemId) => {
  const lines = await prisma.purchaseOrderLine.findMany({
    where: { ...(itemId ? { itemId } : {}), purchaseOrder: { organizationId, status: { in: ['sent', 'partially_received'] } } },
    select: { itemId: true, quantity: true, receivedQty: true },
  })
  const map = new Map()
  for (const l of lines) map.set(l.itemId, (map.get(l.itemId) ?? 0) + Math.max(0, num(l.quantity) - num(l.receivedQty)))
  return map
}

const expiringBatchCounts = async (organizationId) => {
  const { expiryAlertDays } = await loadSettings(organizationId)
  const rows = await prisma.inventoryBatch.groupBy({
    by: ['itemId'],
    where: {
      item: { organizationId },
      quantity: { gt: 0 },
      expiryDate: { not: null, lte: new Date(Date.now() + expiryAlertDays * DAY_MS) },
    },
    _count: true,
  })
  return new Map(rows.map((r) => [r.itemId, r._count]))
}

export const findItem = async (organizationId, id, db = prisma) => {
  const item = await db.inventoryItem.findFirst({ where: { id, organizationId } })
  if (!item) throw new ApiError(404, 'Item not found')
  return item
}

const batchOut = (b, today = Date.now()) => ({
  id: b.id,
  batchNo: b.batchNo,
  locationId: b.locationId,
  location: b.location?.name,
  expiryDate: isoDate(b.expiryDate),
  daysToExpiry: b.expiryDate ? Math.floor((b.expiryDate.getTime() - today) / DAY_MS) + 1 : null,
  quantity: round3(num(b.quantity)),
  unitCost: round2(num(b.unitCost)),
})

export const getItem = async (req, id) => {
  const item = await prisma.inventoryItem.findFirst({ where: { id, organizationId: req.orgId }, include: itemInclude })
  if (!item) throw new ApiError(404, 'Item not found')
  const [batches, movements, onOrder, openLines, assets] = await Promise.all([
    item.trackBatches
      ? prisma.inventoryBatch.findMany({
          where: { itemId: id, quantity: { gt: 0 } },
          include: { location: { select: { name: true } } },
          orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { batchNo: 'asc' }],
        })
      : [],
    prisma.stockMovement.findMany({ where: { itemId: id }, include: movementInclude, orderBy: { createdAt: 'desc' }, take: 50 }),
    openOrderQuantities(req.orgId, id),
    prisma.purchaseOrderLine.findMany({
      where: { itemId: id, purchaseOrder: { status: { in: ['sent', 'partially_received'] } } },
      include: { purchaseOrder: { select: { id: true, number: true, expectedDate: true, supplier: { select: { name: true } } } } },
    }),
    item.kind === 'asset'
      ? prisma.inventoryAsset.findMany({
          where: { itemId: id },
          include: { assignedTo: { select: { id: true, name: true } }, location: { select: { id: true, name: true } } },
          orderBy: { assetTag: 'asc' },
        })
      : [],
  ])
  return itemOut(item, {
    onOrder: round3(onOrder.get(id) ?? 0),
    batches: batches.map((b) => batchOut(b)),
    movements: movements.map(movementOut),
    openOrders: openLines.map((l) => ({
      purchaseOrderId: l.purchaseOrder.id,
      number: l.purchaseOrder.number,
      supplier: l.purchaseOrder.supplier.name,
      expectedDate: isoDate(l.purchaseOrder.expectedDate),
      outstanding: round3(num(l.quantity) - num(l.receivedQty)),
    })),
    units: assets.map((a) => ({
      id: a.id,
      assetTag: a.assetTag,
      serialNumber: a.serialNumber,
      status: a.status,
      condition: a.condition,
      assignedTo: a.assignedTo,
      location: a.location,
    })),
  })
}

const checkSupplier = async (organizationId, supplierId) => {
  if (supplierId) await findSupplier(organizationId, supplierId)
}

export const createItem = async (req, data) => {
  const { openingStock, ...fields } = data
  await checkSupplier(req.orgId, fields.preferredSupplierId)
  if (fields.kind === 'asset') fields.trackBatches = false
  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.inventoryItem.create({ data: { ...fields, avgCost: fields.costPrice ?? 0, organizationId: req.orgId } })
    if (openingStock?.quantity && fields.kind !== 'asset') {
      await activeLocation(req.orgId, openingStock.locationId, tx)
      const locked = await lockItem(tx, req.orgId, created.id)
      await move(tx, { organizationId: req.orgId, userId: req.user.id }, locked, {
        locationId: openingStock.locationId,
        delta: openingStock.quantity,
        type: 'opening',
        unitCost: openingStock.unitCost ?? fields.costPrice ?? 0,
        batchNo: openingStock.batchNo,
        expiryDate: openingStock.expiryDate,
        note: 'Opening stock',
      })
    }
    return created
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'added inventory item', target: `${item.name} (${item.sku})` })
  return getItem(req, item.id)
}

export const updateItem = async (req, id, data) => {
  const current = await findItem(req.orgId, id)
  await checkSupplier(req.orgId, data.preferredSupplierId)
  if (data.kind && data.kind !== current.kind) {
    const [movements, assets] = await Promise.all([
      prisma.stockMovement.count({ where: { itemId: id } }),
      prisma.inventoryAsset.count({ where: { itemId: id } }),
    ])
    if (movements || assets) throw new ApiError(400, 'This item already has stock or units, so it can’t switch between stock and asset')
  }
  if (data.trackBatches === false && current.trackBatches) {
    if (await prisma.inventoryBatch.count({ where: { itemId: id, quantity: { gt: 0 } } })) {
      throw new ApiError(400, 'Batches still hold stock. Use it up or count it to zero before turning batch tracking off.')
    }
  }
  if (data.trackBatches === true && !current.trackBatches) {
    if (await prisma.inventoryStock.count({ where: { itemId: id, quantity: { gt: 0 } } })) {
      throw new ApiError(400, 'Turn on batch tracking while the item has no stock (count it to zero, then receive it again in batches)')
    }
  }
  await prisma.inventoryItem.update({ where: { id }, data })
  checkLowStock(req.orgId, [id]) // the reorder level may have changed
  return getItem(req, id)
}

/** Deletes an item with no history; one with history is archived instead. */
export const removeItem = async (req, id) => {
  const item = await findItem(req.orgId, id)
  const [movements, assets, lines] = await Promise.all([
    prisma.stockMovement.count({ where: { itemId: id } }),
    prisma.inventoryAsset.count({ where: { itemId: id } }),
    prisma.purchaseOrderLine.count({ where: { itemId: id } }),
  ])
  if (movements || assets || lines) {
    await prisma.inventoryItem.update({ where: { id }, data: { archived: true } })
    return { archived: true }
  }
  await prisma.inventoryItem.delete({ where: { id } })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted inventory item', target: `${item.name} (${item.sku})` })
  return { archived: false }
}

// ---------- Stock operations ----------

const ctxOf = (req) => ({ organizationId: req.orgId, userId: req.user.id })

const stockOp = async (req, itemId, fn) => {
  const result = await prisma.$transaction(async (tx) => {
    const item = await lockItem(tx, req.orgId, itemId)
    if (item.archived) throw new ApiError(400, `${item.name} is archived`)
    return fn(tx, item)
  })
  checkLowStock(req.orgId, [itemId])
  return result
}

/** Stock received without a purchase order (a delivery, a return from a customer). */
export const receive = async (req, data) =>
  stockOp(req, data.itemId, async (tx, item) => {
    await activeLocation(req.orgId, data.locationId, tx)
    const movements = await move(tx, ctxOf(req), item, {
      locationId: data.locationId,
      delta: data.quantity,
      type: 'receipt',
      unitCost: data.unitCost ?? num(item.costPrice),
      batchNo: data.batchNo,
      expiryDate: data.expiryDate,
      reference: data.reference,
      note: data.note,
    })
    return { movements }
  })

/** Stock used, sold or written off. Batch items: from the given batch, else first-expiring first. */
export const issue = async (req, data) =>
  stockOp(req, data.itemId, async (tx, item) => {
    await findLocation(req.orgId, data.locationId, tx)
    const movements = await move(tx, ctxOf(req), item, {
      locationId: data.locationId,
      delta: -data.quantity,
      type: 'issue',
      batchId: data.batchId,
      reference: data.reference,
      note: data.note,
    })
    return { movements }
  })

/** Stock count: sets the quantity at a location (or in one batch) to what was counted. */
export const adjust = async (req, data) =>
  stockOp(req, data.itemId, async (tx, item) => {
    await findLocation(req.orgId, data.locationId, tx)
    let current
    let batchId = data.batchId
    if (item.trackBatches) {
      if (batchId) {
        const batch = await tx.inventoryBatch.findFirst({ where: { id: batchId, itemId: item.id, locationId: data.locationId } })
        if (!batch) throw new ApiError(404, 'That batch isn’t at this location')
        current = num(batch.quantity)
      } else {
        if (!data.batchNo?.trim()) throw new ApiError(400, 'Choose the batch you counted, or enter a new batch number')
        const batch = await tx.inventoryBatch.findUnique({
          where: { itemId_locationId_batchNo: { itemId: item.id, locationId: data.locationId, batchNo: data.batchNo.trim() } },
        })
        current = num(batch?.quantity)
        batchId = batch?.id
      }
    } else {
      current = num((await tx.inventoryStock.findUnique({ where: { itemId_locationId: { itemId: item.id, locationId: data.locationId } } }))?.quantity)
    }
    const delta = round3(data.countedQuantity - current)
    if (Math.abs(delta) < QTY_EPSILON) return { movements: [], unchanged: true }
    const movements = await move(tx, ctxOf(req), item, {
      locationId: data.locationId,
      delta,
      type: 'adjustment',
      batchId,
      batchNo: data.batchNo,
      expiryDate: data.expiryDate,
      unitCost: delta > 0 ? num(item.avgCost) : undefined,
      reference: data.reference,
      note: data.note ?? `Counted ${round3(data.countedQuantity)} (was ${round3(current)})`,
    })
    return { movements }
  })

/** Moves stock between two locations; batches keep their number and expiry. */
export const transfer = async (req, data) => {
  if (data.fromLocationId === data.toLocationId) throw new ApiError(400, 'Choose two different locations')
  return stockOp(req, data.itemId, async (tx, item) => {
    const [from, to] = await Promise.all([findLocation(req.orgId, data.fromLocationId, tx), activeLocation(req.orgId, data.toLocationId, tx)])
    const transferId = randomUUID()
    const reference = data.reference ?? `${from.name} → ${to.name}`
    const out = await move(tx, ctxOf(req), item, {
      locationId: from.id,
      delta: -data.quantity,
      type: 'transfer_out',
      batchId: data.batchId,
      transferId,
      reference,
      note: data.note,
    })
    const into = []
    for (const part of out) {
      into.push(
        ...(await move(tx, ctxOf(req), item, {
          locationId: to.id,
          delta: -part.quantity,
          type: 'transfer_in',
          unitCost: part.unitCost,
          batchNo: part.batchNo,
          expiryDate: part.expiryDate,
          transferId,
          reference,
          note: data.note,
        })),
      )
    }
    return { movements: [...out, ...into] }
  })
}

// ---------- Movements (the ledger) ----------

const movementInclude = {
  item: { select: { id: true, name: true, sku: true, unit: true } },
  location: { select: { id: true, name: true } },
  batch: { select: { batchNo: true, expiryDate: true } },
  createdBy: { select: { id: true, name: true } },
  purchaseOrder: { select: { id: true, number: true } },
}

const movementOut = (m) => ({
  id: m.id,
  type: m.type,
  item: m.item,
  location: m.location,
  batchNo: m.batch?.batchNo ?? null,
  expiryDate: isoDate(m.batch?.expiryDate),
  quantity: round3(num(m.quantity)),
  unitCost: m.unitCost == null ? null : round2(num(m.unitCost)),
  value: m.unitCost == null ? null : round2(num(m.quantity) * num(m.unitCost)),
  balanceAfter: round3(num(m.balanceAfter)),
  reference: m.reference,
  note: m.note,
  transferId: m.transferId,
  purchaseOrder: m.purchaseOrder,
  createdBy: m.createdBy,
  createdAt: m.createdAt,
})

const movementWhere = (organizationId, q) => ({
  organizationId,
  ...(q.itemId ? { itemId: q.itemId } : {}),
  ...(q.locationId ? { locationId: q.locationId } : {}),
  ...(q.type ? { type: q.type } : {}),
  ...(q.from || q.to
    ? {
        createdAt: {
          ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}),
          ...(q.to ? { lt: new Date(new Date(`${q.to}T00:00:00Z`).getTime() + DAY_MS) } : {}),
        },
      }
    : {}),
})

export const listMovements = async (req, q) => {
  const where = movementWhere(req.orgId, q)
  const [total, rows] = await Promise.all([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where,
      include: movementInclude,
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ])
  return { total, page: q.page, pageSize: q.pageSize, movements: rows.map(movementOut) }
}

// ---------- Overview ----------

export const overview = async (req) => {
  const [items, locations, settings, recent, openPos, assets] = await Promise.all([
    listItems(req),
    prisma.inventoryLocation.findMany({ where: { organizationId: req.orgId, archived: false }, select: { id: true, name: true } }),
    loadSettings(req.orgId),
    prisma.stockMovement.findMany({ where: { organizationId: req.orgId }, include: movementInclude, orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.purchaseOrder.findMany({
      where: { organizationId: req.orgId, status: { in: ['draft', 'sent', 'partially_received'] } },
      include: { supplier: { select: { name: true } } },
      orderBy: [{ expectedDate: { sort: 'asc', nulls: 'last' } }],
      take: 8,
    }),
    prisma.inventoryAsset.groupBy({ by: ['status'], where: { organizationId: req.orgId }, _count: true }),
  ])
  const today = new Date()
  const expiring = await prisma.inventoryBatch.findMany({
    where: {
      item: { organizationId: req.orgId, archived: false },
      quantity: { gt: 0 },
      expiryDate: { not: null, lte: new Date(today.getTime() + settings.expiryAlertDays * DAY_MS) },
    },
    include: { item: { select: { id: true, name: true, sku: true, unit: true } }, location: { select: { name: true } } },
    orderBy: { expiryDate: 'asc' },
    take: 20,
  })
  const active = items.filter((i) => !i.archived)
  const stock = active.filter((i) => i.kind === 'stock')
  const low = stock.filter((i) => i.status === 'low' || i.status === 'out')
  const assetCount = (s) => assets.find((a) => a.status === s)?._count ?? 0
  const valueByLocation = locations.map((l) => ({
    id: l.id,
    name: l.name,
    value: round2(stock.reduce((s, i) => s + (i.byLocation[l.id] ?? 0) * i.avgCost, 0)),
  }))

  return {
    stats: {
      items: active.length,
      stockItems: stock.length,
      stockValue: round2(stock.reduce((s, i) => s + i.stockValue, 0)),
      lowStock: low.filter((i) => i.status === 'low').length,
      outOfStock: low.filter((i) => i.status === 'out').length,
      expiringBatches: expiring.length,
      openPurchaseOrders: openPos.length,
      assets: { available: assetCount('available'), assigned: assetCount('assigned'), inRepair: assetCount('in_repair') },
    },
    valueByLocation,
    // Low items with what to order, grouped later by preferred supplier on the page.
    reorder: low.map((i) => ({
      id: i.id,
      name: i.name,
      sku: i.sku,
      unit: i.unit,
      onHand: i.onHand,
      onOrder: i.onOrder,
      reorderLevel: i.reorderLevel,
      suggestedQty: round3(Math.max(i.reorderQty ?? 0, (i.reorderLevel ?? 0) * 2 - i.onHand - i.onOrder, 1)),
      costPrice: i.costPrice,
      gstRate: i.gstRate,
      status: i.status,
      preferredSupplier: i.preferredSupplier,
    })),
    expiring: expiring.map((b) => ({ ...batchOut(b, today.getTime()), item: b.item })),
    recentMovements: recent.map(movementOut),
    openPurchaseOrders: openPos.map((p) => ({
      id: p.id,
      number: p.number,
      supplier: p.supplier.name,
      status: p.status,
      expectedDate: isoDate(p.expectedDate),
      total: num(p.total),
    })),
  }
}

// ---------- Members (for assigning assets) ----------

export const members = (req) =>
  prisma.user.findMany({
    where: { organizationId: req.orgId, isActive: true },
    select: { id: true, name: true, email: true, profile: { select: { designation: true, department: true } } },
    orderBy: { name: 'asc' },
  }).then((users) =>
    users.map((u) => ({ id: u.id, name: u.name, email: u.email, designation: u.profile?.designation ?? null, department: u.profile?.department ?? null })),
  )

// ---------- CSV ----------

const csvCell = (v) => {
  if (v == null) return ''
  const s = String(v)
  // Leading = + - @ would run as a formula in Excel: prefix a quote.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const csv = (rows) => `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`

export const ITEM_CSV_COLUMNS = [
  'sku', 'name', 'kind', 'category', 'unit', 'hsn_code', 'gst_rate', 'cost_price', 'selling_price',
  'reorder_level', 'reorder_qty', 'track_batches', 'preferred_supplier', 'description',
]

export const exportItems = async (req) => {
  const [items, locations] = await Promise.all([
    listItems(req),
    prisma.inventoryLocation.findMany({ where: { organizationId: req.orgId }, orderBy: { name: 'asc' } }),
  ])
  const head = [...ITEM_CSV_COLUMNS, 'on_hand', 'avg_cost', 'stock_value', ...locations.map((l) => `stock_${l.name}`), 'archived']
  const rows = items.map((i) => [
    i.sku, i.name, i.kind, i.category, i.unit, i.hsnCode, i.gstRate, i.costPrice, i.sellingPrice,
    i.reorderLevel, i.reorderQty, i.trackBatches ? 'yes' : 'no', i.preferredSupplier?.name, i.description,
    i.kind === 'asset' ? i.assets?.total ?? 0 : i.onHand, i.avgCost, i.stockValue,
    ...locations.map((l) => i.byLocation[l.id] ?? 0),
    i.archived ? 'yes' : 'no',
  ])
  return { filename: `inventory-items-${isoDate(new Date())}.csv`, content: csv([head, ...rows]) }
}

const TYPE_LABEL = {
  opening: 'Opening stock',
  receipt: 'Received',
  po_receipt: 'Received (PO)',
  issue: 'Issued',
  adjustment: 'Stock count',
  transfer_out: 'Transfer out',
  transfer_in: 'Transfer in',
}

export const exportMovements = async (req, q) => {
  const rows = await prisma.stockMovement.findMany({
    where: movementWhere(req.orgId, q),
    include: movementInclude,
    orderBy: { createdAt: 'desc' },
    take: 50000,
  })
  const head = ['date', 'type', 'sku', 'item', 'location', 'batch', 'expiry', 'quantity', 'unit', 'unit_cost', 'value', 'balance_after', 'reference', 'note', 'by']
  const body = rows.map(movementOut).map((m) => [
    m.createdAt.toISOString().replace('T', ' ').slice(0, 16), TYPE_LABEL[m.type], m.item.sku, m.item.name, m.location.name,
    m.batchNo, m.expiryDate, m.quantity, m.item.unit, m.unitCost, m.value, m.balanceAfter, m.reference ?? m.purchaseOrder?.number, m.note,
    m.createdBy?.name,
  ])
  return { filename: `stock-movements-${isoDate(new Date())}.csv`, content: csv([head, ...body]) }
}

/**
 * Creates or updates items from CSV rows (parsed on the page), matched by SKU. Opening stock, if
 * given, is added at the chosen location for new stock items only. With dryRun nothing is saved and
 * each row comes back with what would happen or what's wrong.
 */
export const importItems = async (req, { rows, locationId, dryRun }) => {
  if (locationId) await activeLocation(req.orgId, locationId)
  const [existing, suppliers] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { organizationId: req.orgId }, select: { id: true, sku: true, kind: true } }),
    prisma.inventorySupplier.findMany({ where: { organizationId: req.orgId }, select: { id: true, name: true } }),
  ])
  const bySku = new Map(existing.map((i) => [i.sku.toLowerCase(), i]))
  const supplierByName = new Map(suppliers.map((s) => [s.name.toLowerCase(), s.id]))
  const seen = new Set()

  const results = rows.map((row, index) => {
    const errors = []
    const sku = row.sku.trim()
    if (seen.has(sku.toLowerCase())) errors.push('SKU appears twice in the file')
    seen.add(sku.toLowerCase())
    const match = bySku.get(sku.toLowerCase())
    if (match && row.kind && row.kind !== match.kind) errors.push(`Already exists as ${match.kind === 'asset' ? 'an asset' : 'a stock item'}`)
    let preferredSupplierId
    if (row.preferredSupplier) {
      preferredSupplierId = supplierByName.get(row.preferredSupplier.toLowerCase())
      if (!preferredSupplierId) errors.push(`No supplier named “${row.preferredSupplier}”`)
    }
    if (row.openingStock && !match && !locationId) errors.push('Choose a location for opening stock')
    if (row.openingStock && row.trackBatches && !row.batchNo) errors.push('Batch-tracked: give a batch_no for opening stock')
    return { index, row, match, preferredSupplierId, errors, action: match ? 'update' : 'create' }
  })

  const summary = {
    create: results.filter((r) => !r.errors.length && r.action === 'create').length,
    update: results.filter((r) => !r.errors.length && r.action === 'update').length,
    errors: results.filter((r) => r.errors.length).length,
  }
  const report = results.map((r) => ({ line: r.index + 2, sku: r.row.sku, name: r.row.name, action: r.action, errors: r.errors }))
  if (dryRun || summary.errors) return { saved: false, summary, rows: report }

  const touched = []
  await prisma.$transaction(
    async (tx) => {
      for (const r of results) {
        const { openingStock, batchNo, expiryDate, preferredSupplier, ...fields } = r.row
        const data = { ...fields, sku: fields.sku.trim(), ...(r.preferredSupplierId !== undefined ? { preferredSupplierId: r.preferredSupplierId } : {}) }
        if (data.kind === 'asset') data.trackBatches = false
        if (r.match) {
          delete data.kind
          await tx.inventoryItem.update({ where: { id: r.match.id }, data })
          touched.push(r.match.id)
        } else {
          const created = await tx.inventoryItem.create({ data: { ...data, avgCost: data.costPrice ?? 0, organizationId: req.orgId } })
          touched.push(created.id)
          if (openingStock && created.kind === 'stock') {
            const locked = await lockItem(tx, req.orgId, created.id)
            await move(tx, ctxOf(req), locked, {
              locationId,
              delta: openingStock,
              type: 'opening',
              unitCost: data.costPrice ?? 0,
              batchNo,
              expiryDate,
              note: 'Opening stock (CSV import)',
            })
          }
        }
      }
    },
    { timeout: 60000 },
  )
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'imported inventory items:', target: `${summary.create} new, ${summary.update} updated` })
  checkLowStock(req.orgId, touched)
  return { saved: true, summary, rows: report }
}
