import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import * as inv from '../controllers/invoice.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentRenderLimiter, documentSendLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  bulkCreateSchema,
  bulkSendSchema,
  clientIdParam,
  createSchema,
  creditNoteSchema,
  fromProposalSchema,
  listQuery,
  paymentSchema,
  recurringCreateSchema,
  recurringUpdateSchema,
  sendSchema,
  settingsSchema,
  statementQuery,
  statementSendSchema,
  tokenParam,
  updateSchema,
} from '../validations/invoice.validation.js'

// ---------- Signed-in team: /api/invoices ----------

export const invoiceRoutes = Router()
const id = validate(idParam, 'params')
const client = validate(clientIdParam, 'params')
const manage = requirePermission('invoices.view', 'invoices.manage')
// Bulk sending renders a PDF per invoice; allow a month's run in one go.
const bulkLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many bulk sends in the last hour, please try again later' },
})

invoiceRoutes.use(requireAuth, requirePermission('invoices.view'))
invoiceRoutes.get('/', validate(listQuery, 'query'), inv.list)
invoiceRoutes.get('/options', inv.options)
invoiceRoutes.get('/settings', inv.getSettings)
invoiceRoutes.put('/settings', manage, validate(settingsSchema), inv.updateSettings)
invoiceRoutes.get('/clients', inv.clients)
invoiceRoutes.get('/statements/:clientId', client, validate(statementQuery, 'query'), inv.statement)
invoiceRoutes.get('/statements/:clientId/pdf', client, validate(statementQuery, 'query'), documentRenderLimiter, inv.statementPdf)
invoiceRoutes.post('/statements/:clientId/send', manage, client, documentSendLimiter, validate(statementSendSchema), inv.sendStatement)
invoiceRoutes.post('/bulk', manage, validate(bulkCreateSchema), inv.bulkCreate)
invoiceRoutes.post('/bulk/send', manage, bulkLimiter, validate(bulkSendSchema), inv.bulkSend)
invoiceRoutes.post('/from-proposal', manage, validate(fromProposalSchema), inv.fromProposal)
invoiceRoutes.get('/recurring', inv.listRecurring)
invoiceRoutes.post('/recurring', manage, validate(recurringCreateSchema), inv.createRecurring)
invoiceRoutes.patch('/recurring/:id', manage, id, validate(recurringUpdateSchema), inv.updateRecurring)
invoiceRoutes.delete('/recurring/:id', manage, id, inv.removeRecurring)
invoiceRoutes.post('/recurring/:id/run', manage, id, inv.runRecurring)
invoiceRoutes.delete('/payments/:id', manage, id, inv.removePayment)
invoiceRoutes.get('/credit-notes/:id/pdf', id, documentRenderLimiter, inv.creditNotePdf)
invoiceRoutes.post('/', manage, validate(createSchema), inv.create)
invoiceRoutes.get('/:id', id, inv.get)
invoiceRoutes.patch('/:id', manage, id, validate(updateSchema), inv.update)
invoiceRoutes.delete('/:id', manage, id, inv.remove)
invoiceRoutes.get('/:id/pdf', id, documentRenderLimiter, inv.pdf)
invoiceRoutes.post('/:id/send', manage, id, documentSendLimiter, validate(sendSchema), inv.send)
invoiceRoutes.post('/:id/mark-sent', manage, id, inv.markSent)
invoiceRoutes.post('/:id/payments', manage, id, validate(paymentSchema), inv.addPayment)
invoiceRoutes.post('/:id/credit-notes', manage, id, validate(creditNoteSchema), inv.createCreditNote)

// ---------- The client's link: /api/public/invoices/:token (no sign-in) ----------

export const publicInvoiceRoutes = Router()
const byIp = (limit, message) => rateLimit({ windowMs: 10 * 60 * 1000, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { message } })
const token = validate(tokenParam, 'params')
publicInvoiceRoutes.get('/:token', byIp(120, 'Too many requests, please try again shortly'), token, inv.publicView)
publicInvoiceRoutes.get('/:token/pdf', byIp(20, 'Too many downloads, please try again in a few minutes'), token, inv.publicPdf)
