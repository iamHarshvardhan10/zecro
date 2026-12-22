import { Router } from 'express'
import * as inv from '../controllers/inventory.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentRenderLimiter, documentSendLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  adjustSchema,
  assetCreateSchema,
  assetListQuery,
  assetNoteSchema,
  assetStatusSchema,
  assetUpdateSchema,
  assignSchema,
  importSchema,
  issueSchema,
  itemCreateSchema,
  itemUpdateSchema,
  locationSchema,
  locationUpdateSchema,
  movementQuery,
  poCreateSchema,
  poListQuery,
  poReceiveSchema,
  poSendSchema,
  poUpdateSchema,
  receiveSchema,
  returnSchema,
  settingsSchema,
  supplierSchema,
  supplierUpdateSchema,
  transferSchema,
} from '../validations/inventory.validation.js'

const router = Router()

const id = validate(idParam, 'params')
const view = requirePermission('inventory.view')
const manage = requirePermission('inventory.view', 'inventory.manage')

router.use(requireAuth)

// Every member: the assets they have.
router.get('/assets/mine', inv.myAssets)

router.use(view)

router.get('/overview', inv.overview)
router.get('/members', inv.members)
router.get('/settings', inv.getSettings)
router.put('/settings', manage, validate(settingsSchema), inv.updateSettings)

// Locations
router.get('/locations', inv.listLocations)
router.post('/locations', manage, validate(locationSchema), inv.createLocation)
router.patch('/locations/:id', manage, id, validate(locationUpdateSchema), inv.updateLocation)
router.delete('/locations/:id', manage, id, inv.removeLocation)

// Suppliers
router.get('/suppliers', inv.listSuppliers)
router.post('/suppliers', manage, validate(supplierSchema), inv.createSupplier)
router.patch('/suppliers/:id', manage, id, validate(supplierUpdateSchema), inv.updateSupplier)
router.delete('/suppliers/:id', manage, id, inv.removeSupplier)

// Items (export / import before /:id)
router.get('/items', inv.listItems)
router.get('/items/export', inv.exportItems)
router.post('/items/import', manage, validate(importSchema), inv.importItems)
router.post('/items', manage, validate(itemCreateSchema), inv.createItem)
router.get('/items/:id', id, inv.getItem)
router.patch('/items/:id', manage, id, validate(itemUpdateSchema), inv.updateItem)
router.delete('/items/:id', manage, id, inv.removeItem)

// Stock operations and the ledger
router.post('/stock/receive', manage, validate(receiveSchema), inv.receive)
router.post('/stock/issue', manage, validate(issueSchema), inv.issue)
router.post('/stock/adjust', manage, validate(adjustSchema), inv.adjust)
router.post('/stock/transfer', manage, validate(transferSchema), inv.transfer)
router.get('/movements', validate(movementQuery, 'query'), inv.listMovements)
router.get('/movements/export', validate(movementQuery, 'query'), inv.exportMovements)

// Purchase orders
router.get('/purchase-orders', validate(poListQuery, 'query'), inv.listPurchaseOrders)
router.post('/purchase-orders', manage, validate(poCreateSchema), inv.createPurchaseOrder)
router.get('/purchase-orders/:id', id, inv.getPurchaseOrder)
router.patch('/purchase-orders/:id', manage, id, validate(poUpdateSchema), inv.updatePurchaseOrder)
router.delete('/purchase-orders/:id', manage, id, inv.removePurchaseOrder)
router.post('/purchase-orders/:id/cancel', manage, id, inv.cancelPurchaseOrder)
router.post('/purchase-orders/:id/mark-sent', manage, id, inv.markPurchaseOrderSent)
router.post('/purchase-orders/:id/receive', manage, id, validate(poReceiveSchema), inv.receivePurchaseOrder)
router.post('/purchase-orders/:id/send', manage, id, documentSendLimiter, validate(poSendSchema), inv.sendPurchaseOrder)
router.get('/purchase-orders/:id/pdf', id, documentRenderLimiter, inv.purchaseOrderPdf)

// Assets
router.get('/assets', validate(assetListQuery, 'query'), inv.listAssets)
router.post('/assets', manage, validate(assetCreateSchema), inv.createAssets)
router.get('/assets/:id', id, inv.getAsset)
router.patch('/assets/:id', manage, id, validate(assetUpdateSchema), inv.updateAsset)
router.delete('/assets/:id', manage, id, inv.removeAsset)
router.post('/assets/:id/assign', manage, id, validate(assignSchema), inv.assignAsset)
router.post('/assets/:id/return', manage, id, validate(returnSchema), inv.returnAsset)
router.post('/assets/:id/status', manage, id, validate(assetStatusSchema), inv.setAssetStatus)
router.post('/assets/:id/notes', manage, id, validate(assetNoteSchema), inv.addAssetNote)

export default router
