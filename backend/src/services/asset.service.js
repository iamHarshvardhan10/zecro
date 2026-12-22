import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { logActivity } from './activity.service.js'
import { activeLocation, findItem, nextNumber } from './inventory.service.js'

// Assets: individual units of asset items (laptops, phones…), each with a tag, serial number,
// condition, warranty and a history of who had it.
//
//   available ──assign──▶ assigned ──return──▶ available
//   available / assigned ──repair──▶ in_repair ──repaired──▶ available
//   any ──retire / lost──▶ retired / lost  (can be brought back to available)

const num = (d) => (d == null ? null : Number(d))
const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const toDbDate = (iso) => (iso ? new Date(`${iso}T00:00:00Z`) : null)
const DAY_MS = 24 * 60 * 60 * 1000

const include = {
  item: { select: { id: true, name: true, sku: true, category: true } },
  location: { select: { id: true, name: true } },
  assignedTo: { select: { id: true, name: true, email: true } },
  purchaseOrder: { select: { id: true, number: true } },
}

const assetOut = (a) => ({
  id: a.id,
  assetTag: a.assetTag,
  serialNumber: a.serialNumber,
  status: a.status,
  condition: a.condition,
  item: a.item,
  location: a.location,
  assignedTo: a.assignedTo,
  assignedAt: a.assignedAt,
  dueBackAt: isoDate(a.dueBackAt),
  overdue: a.status === 'assigned' && !!a.dueBackAt && a.dueBackAt.getTime() < Date.now() - DAY_MS,
  purchaseDate: isoDate(a.purchaseDate),
  purchaseCost: num(a.purchaseCost),
  warrantyUntil: isoDate(a.warrantyUntil),
  warrantyExpired: !!a.warrantyUntil && a.warrantyUntil.getTime() < Date.now() - DAY_MS,
  purchaseOrder: a.purchaseOrder,
  notes: a.notes,
  updatedAt: a.updatedAt,
})

export const list = async (req, q) => {
  const rows = await prisma.inventoryAsset.findMany({
    where: {
      organizationId: req.orgId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.itemId ? { itemId: q.itemId } : {}),
      ...(q.assignedToId ? { assignedToId: q.assignedToId } : {}),
    },
    include,
    orderBy: { assetTag: 'asc' },
  })
  return rows.map(assetOut)
}

const find = async (organizationId, id, db = prisma) => {
  const asset = await db.inventoryAsset.findFirst({ where: { id, organizationId }, include })
  if (!asset) throw new ApiError(404, 'Asset not found')
  return asset
}

export const get = async (req, id) => {
  const asset = await find(req.orgId, id)
  const events = await prisma.assetEvent.findMany({
    where: { assetId: id },
    include: { user: { select: { id: true, name: true } }, by: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return {
    ...assetOut(asset),
    events: events.map((e) => ({ id: e.id, type: e.type, user: e.user, by: e.by, condition: e.condition, note: e.note, createdAt: e.createdAt })),
  }
}

/** Adds units of an asset item: one per serial number, or `count` without serials. */
export const create = async (req, data) => {
  const item = await findItem(req.orgId, data.itemId)
  if (item.kind !== 'asset') throw new ApiError(400, `${item.name} is a stock item. Turn it into an asset item to track units.`)
  if (data.locationId) await activeLocation(req.orgId, data.locationId)
  const serials = (data.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean)
  const count = serials.length || data.count || 1
  if (count > 200) throw new ApiError(400, 'Add at most 200 units at a time')

  const ids = await prisma.$transaction(async (tx) => {
    const created = []
    for (let n = 0; n < count; n++) {
      const assetTag = data.assetTag && count === 1 ? data.assetTag : await nextNumber(tx, req.orgId, 'asset')
      const asset = await tx.inventoryAsset.create({
        data: {
          organizationId: req.orgId,
          itemId: item.id,
          assetTag,
          serialNumber: serials[n] ?? null,
          condition: data.condition ?? 'new',
          locationId: data.locationId ?? null,
          purchaseDate: toDbDate(data.purchaseDate),
          purchaseCost: data.purchaseCost ?? null,
          warrantyUntil: toDbDate(data.warrantyUntil),
          notes: data.notes ?? null,
        },
      })
      await tx.assetEvent.create({ data: { assetId: asset.id, type: 'created', byId: req.user.id, condition: asset.condition } })
      created.push(asset.id)
    }
    return created
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `added ${count} unit${count === 1 ? '' : 's'} of`, target: item.name })
  return ids.length === 1 ? [await get(req, ids[0])] : list(req, { itemId: item.id }).then((all) => all.filter((a) => ids.includes(a.id)))
}

export const update = async (req, id, data) => {
  await find(req.orgId, id)
  if (data.locationId) await activeLocation(req.orgId, data.locationId)
  await prisma.inventoryAsset.update({
    where: { id },
    data: {
      ...data,
      ...(data.purchaseDate !== undefined ? { purchaseDate: toDbDate(data.purchaseDate) } : {}),
      ...(data.warrantyUntil !== undefined ? { warrantyUntil: toDbDate(data.warrantyUntil) } : {}),
    },
  })
  return get(req, id)
}

export const remove = async (req, id) => {
  const asset = await find(req.orgId, id)
  if (asset.status === 'assigned') throw new ApiError(409, `${asset.assetTag} is with ${asset.assignedTo?.name ?? 'someone'}. Take it back first.`)
  await prisma.inventoryAsset.delete({ where: { id } })
}

export const assign = async (req, id, { userId, dueBackAt, condition, note }) => {
  const asset = await find(req.orgId, id)
  if (asset.status !== 'available') {
    throw new ApiError(409, asset.status === 'assigned' ? `${asset.assetTag} is already with ${asset.assignedTo?.name}` : `${asset.assetTag} is ${asset.status.replace('_', ' ')}`)
  }
  const member = await prisma.user.findFirst({ where: { id: userId, organizationId: req.orgId, isActive: true }, select: { id: true, name: true } })
  if (!member) throw new ApiError(404, 'Member not found')
  await prisma.$transaction([
    prisma.inventoryAsset.update({
      where: { id },
      data: { status: 'assigned', assignedToId: member.id, assignedAt: new Date(), dueBackAt: toDbDate(dueBackAt), ...(condition ? { condition } : {}) },
    }),
    prisma.assetEvent.create({ data: { assetId: id, type: 'assigned', userId: member.id, byId: req.user.id, condition: condition ?? asset.condition, note } }),
  ])
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `gave ${asset.assetTag} (${asset.item.name}) to`, target: member.name })
  return get(req, id)
}

export const giveBack = async (req, id, { condition, locationId, note }) => {
  const asset = await find(req.orgId, id)
  if (asset.status !== 'assigned') throw new ApiError(409, `${asset.assetTag} isn’t assigned to anyone`)
  if (locationId) await activeLocation(req.orgId, locationId)
  await prisma.$transaction([
    prisma.inventoryAsset.update({
      where: { id },
      data: {
        status: condition === 'damaged' ? 'in_repair' : 'available',
        assignedToId: null,
        assignedAt: null,
        dueBackAt: null,
        condition,
        ...(locationId ? { locationId } : {}),
      },
    }),
    prisma.assetEvent.create({ data: { assetId: id, type: 'returned', userId: asset.assignedToId, byId: req.user.id, condition, note } }),
  ])
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `took back ${asset.assetTag} from`, target: asset.assignedTo?.name ?? 'a member' })
  return get(req, id)
}

const STATUS_EVENT = { in_repair: 'repair', available: 'repaired', retired: 'retired', lost: 'lost' }

/** Sends to repair, brings back from repair / retirement, retires or marks lost. */
export const setStatus = async (req, id, { status, condition, note }) => {
  const asset = await find(req.orgId, id)
  if (asset.status === status) throw new ApiError(409, `${asset.assetTag} is already ${status.replace('_', ' ')}`)
  const wasAssigned = asset.status === 'assigned'
  await prisma.$transaction([
    prisma.inventoryAsset.update({
      where: { id },
      data: {
        status,
        ...(condition ? { condition } : {}),
        // Repair, retirement or loss ends the assignment.
        ...(wasAssigned ? { assignedToId: null, assignedAt: null, dueBackAt: null } : {}),
      },
    }),
    ...(wasAssigned
      ? [prisma.assetEvent.create({ data: { assetId: id, type: 'returned', userId: asset.assignedToId, byId: req.user.id, condition: condition ?? asset.condition } })]
      : []),
    prisma.assetEvent.create({ data: { assetId: id, type: STATUS_EVENT[status], byId: req.user.id, condition: condition ?? asset.condition, note } }),
  ])
  return get(req, id)
}

export const addNote = async (req, id, { note }) => {
  await find(req.orgId, id)
  await prisma.assetEvent.create({ data: { assetId: id, type: 'note', byId: req.user.id, note } })
  return get(req, id)
}

/** The signed-in member's assets. */
export const mine = async (req) => {
  const rows = await prisma.inventoryAsset.findMany({
    where: { organizationId: req.orgId, assignedToId: req.user.id, status: 'assigned' },
    include,
    orderBy: { assignedAt: 'desc' },
  })
  return rows.map(assetOut)
}
