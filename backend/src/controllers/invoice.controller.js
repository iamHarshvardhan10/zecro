import * as invoices from '../services/invoice.service.js'
import * as ops from '../services/invoiceOps.service.js'
import { STATE_NAMES } from '../services/invoiceCalc.js'

const id = (req) => req.validated.params.id
const sendFile = (res, file) => {
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}

export const list = async (req, res) => res.json(await invoices.list(req, req.validated.query))
export const options = async (req, res) => res.json(await invoices.options(req))
export const get = async (req, res) => res.json({ invoice: await invoices.get(req, id(req)) })
export const create = async (req, res) => res.status(201).json({ invoice: await invoices.create(req, req.body) })
export const update = async (req, res) => res.json({ invoice: await invoices.update(req, id(req), req.body) })
export const remove = async (req, res) => {
  await invoices.remove(req, id(req))
  res.status(204).end()
}
export const send = async (req, res) => res.json(await invoices.send(req, id(req), req.body))
export const markSent = async (req, res) => res.json({ invoice: await invoices.markSent(req, id(req)) })
export const pdf = async (req, res) => sendFile(res, await invoices.pdf(req, id(req)))
export const addPayment = async (req, res) => res.json({ invoice: await invoices.addPayment(req, id(req), req.body) })
export const removePayment = async (req, res) => res.json({ invoice: await invoices.removePayment(req, id(req)) })
export const createCreditNote = async (req, res) => res.json({ invoice: await invoices.createCreditNote(req, id(req), req.body) })
export const creditNotePdf = async (req, res) => sendFile(res, await invoices.creditNotePdf(req, id(req)))
export const fromProposal = async (req, res) => res.status(201).json({ invoice: await invoices.fromProposal(req, req.body) })

export const getSettings = async (req, res) => res.json({ settings: await invoices.getSettings(req), states: STATE_NAMES })
export const updateSettings = async (req, res) => res.json({ settings: await invoices.updateSettings(req, req.body) })

export const bulkCreate = async (req, res) => res.status(201).json(await ops.bulkCreate(req, req.body))
export const bulkSend = async (req, res) => res.json(await ops.bulkSend(req, req.body))
export const clients = async (req, res) => res.json({ clients: await ops.clientsSummary(req) })
export const statement = async (req, res) => res.json(await ops.statement(req, req.validated.params.clientId, req.validated.query))
export const statementPdf = async (req, res) => sendFile(res, await ops.statementPdf(req, req.validated.params.clientId, req.validated.query))
export const sendStatement = async (req, res) => res.json(await ops.sendStatement(req, req.validated.params.clientId, req.body))

export const listRecurring = async (req, res) => res.json({ recurring: await ops.listRecurring(req) })
export const createRecurring = async (req, res) => res.status(201).json({ recurring: await ops.createRecurring(req, req.body) })
export const updateRecurring = async (req, res) => res.json({ recurring: await ops.updateRecurring(req, id(req), req.body) })
export const removeRecurring = async (req, res) => {
  await ops.removeRecurring(req, id(req))
  res.status(204).end()
}
export const runRecurring = async (req, res) => res.json(await ops.runRecurringNow(req, id(req)))

export const publicView = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.json(await invoices.publicView(req.validated.params.token, { record: req.query.preview !== '1' }))
}
export const publicPdf = async (req, res) => sendFile(res, await invoices.publicPdf(req.validated.params.token))
