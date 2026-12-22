import * as assets from '../services/asset.service.js'
import * as inventory from '../services/inventory.service.js'
import * as purchaseOrders from '../services/purchaseOrder.service.js'

const id = (req) => req.validated.params.id
const sendFile = (res, file, contentType) => {
  res.setHeader('Content-Type', file.contentType ?? contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}
const noContent = (res) => res.status(204).end()

// Overview, settings, members
export const overview = async (req, res) => res.json(await inventory.overview(req))
export const getSettings = async (req, res) => res.json({ settings: await inventory.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await inventory.updateSettings(req, req.body) })
export const members = async (req, res) => res.json({ members: await inventory.members(req) })

// Locations
export const listLocations = async (req, res) => res.json({ locations: await inventory.listLocations(req) })
export const createLocation = async (req, res) => res.status(201).json({ location: await inventory.createLocation(req, req.body) })
export const updateLocation = async (req, res) => res.json({ location: await inventory.updateLocation(req, id(req), req.body) })
export const removeLocation = async (req, res) => {
  await inventory.removeLocation(req, id(req))
  noContent(res)
}

// Suppliers
export const listSuppliers = async (req, res) => res.json({ suppliers: await inventory.listSuppliers(req) })
export const createSupplier = async (req, res) => res.status(201).json({ supplier: await inventory.createSupplier(req, req.body) })
export const updateSupplier = async (req, res) => res.json({ supplier: await inventory.updateSupplier(req, id(req), req.body) })
export const removeSupplier = async (req, res) => {
  await inventory.removeSupplier(req, id(req))
  noContent(res)
}

// Items
export const listItems = async (req, res) => res.json({ items: await inventory.listItems(req) })
export const getItem = async (req, res) => res.json({ item: await inventory.getItem(req, id(req)) })
export const createItem = async (req, res) => res.status(201).json({ item: await inventory.createItem(req, req.body) })
export const updateItem = async (req, res) => res.json({ item: await inventory.updateItem(req, id(req), req.body) })
export const removeItem = async (req, res) => res.json(await inventory.removeItem(req, id(req)))
export const exportItems = async (req, res) => sendFile(res, await inventory.exportItems(req), 'text/csv; charset=utf-8')
export const importItems = async (req, res) => res.json(await inventory.importItems(req, req.body))

// Stock operations and the ledger
export const receive = async (req, res) => res.json(await inventory.receive(req, req.body))
export const issue = async (req, res) => res.json(await inventory.issue(req, req.body))
export const adjust = async (req, res) => res.json(await inventory.adjust(req, req.body))
export const transfer = async (req, res) => res.json(await inventory.transfer(req, req.body))
export const listMovements = async (req, res) => res.json(await inventory.listMovements(req, req.validated.query))
export const exportMovements = async (req, res) =>
  sendFile(res, await inventory.exportMovements(req, req.validated.query), 'text/csv; charset=utf-8')

// Purchase orders
export const listPurchaseOrders = async (req, res) =>
  res.json({ purchaseOrders: await purchaseOrders.list(req, req.validated.query) })
export const getPurchaseOrder = async (req, res) => res.json({ purchaseOrder: await purchaseOrders.get(req, id(req)) })
export const createPurchaseOrder = async (req, res) =>
  res.status(201).json({ purchaseOrder: await purchaseOrders.create(req, req.body) })
export const updatePurchaseOrder = async (req, res) =>
  res.json({ purchaseOrder: await purchaseOrders.update(req, id(req), req.body) })
export const removePurchaseOrder = async (req, res) => {
  await purchaseOrders.remove(req, id(req))
  noContent(res)
}
export const cancelPurchaseOrder = async (req, res) => res.json({ purchaseOrder: await purchaseOrders.cancel(req, id(req)) })
export const markPurchaseOrderSent = async (req, res) => res.json({ purchaseOrder: await purchaseOrders.markSent(req, id(req)) })
export const receivePurchaseOrder = async (req, res) =>
  res.json({ purchaseOrder: await purchaseOrders.receive(req, id(req), req.body) })
export const sendPurchaseOrder = async (req, res) => res.json(await purchaseOrders.send(req, id(req), req.body))
export const purchaseOrderPdf = async (req, res) => sendFile(res, await purchaseOrders.pdf(req, id(req)))

// Assets
export const myAssets = async (req, res) => res.json({ assets: await assets.mine(req) })
export const listAssets = async (req, res) => res.json({ assets: await assets.list(req, req.validated.query) })
export const getAsset = async (req, res) => res.json({ asset: await assets.get(req, id(req)) })
export const createAssets = async (req, res) => res.status(201).json({ assets: await assets.create(req, req.body) })
export const updateAsset = async (req, res) => res.json({ asset: await assets.update(req, id(req), req.body) })
export const removeAsset = async (req, res) => {
  await assets.remove(req, id(req))
  noContent(res)
}
export const assignAsset = async (req, res) => res.json({ asset: await assets.assign(req, id(req), req.body) })
export const returnAsset = async (req, res) => res.json({ asset: await assets.giveBack(req, id(req), req.body) })
export const setAssetStatus = async (req, res) => res.json({ asset: await assets.setStatus(req, id(req), req.body) })
export const addAssetNote = async (req, res) => res.json({ asset: await assets.addNote(req, id(req), req.body) })
