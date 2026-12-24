import * as finance from '../services/finance.service.js'
import * as reports from '../services/financeReports.service.js'
import ApiError from '../utils/ApiError.js'

const id = (req) => req.validated.params.id
const q = (req) => req.validated?.query ?? {}
const noContent = (res) => res.status(204).end()
const sendFile = (res, file, inline = true) => {
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; object-src 'self'; style-src 'unsafe-inline'")
  res.setHeader('Cache-Control', 'private, no-store')
  res.send(file.content)
}
const sendCsv = (res, name, content) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
  res.send(`\uFEFF${content}`) // BOM so Excel reads ₹ and names correctly
}

// Reports
export const overview = async (req, res) => res.json(await reports.overview(req, q(req)))
export const ledger = async (req, res) => res.json(await reports.ledger(req, q(req)))
export const ledgerCsv = async (req, res) => {
  const led = await reports.ledger(req, q(req))
  sendCsv(res, `client-project-pnl-${led.period.from}-to-${led.period.to}.csv`, finance.ledgerCsv(led))
}
export const project = async (req, res) => {
  const data = await reports.projectFinance(req, id(req))
  if (!data) throw new ApiError(404, 'Project not found')
  res.json(data)
}
export const client = async (req, res) => {
  const data = await reports.clientFinance(req, id(req))
  if (!data) throw new ApiError(404, 'Client not found')
  res.json(data)
}
export const monthly = async (req, res) => res.json({ months: await reports.monthly(req.orgId, 12) })

// Options
export const options = async (req, res) => res.json(await finance.options(req))

// Expenses & claims
export const listExpenses = async (req, res) => res.json({ expenses: await finance.listExpenses(req, q(req)) })
export const expensesCsv = async (req, res) => sendCsv(res, 'expenses.csv', await finance.expensesCsv(req, q(req)))
export const createExpense = async (req, res) => res.status(201).json({ expense: await finance.createExpense(req, req.body) })
export const updateExpense = async (req, res) => res.json({ expense: await finance.updateExpense(req, id(req), req.body) })
export const deleteExpense = async (req, res) => {
  await finance.deleteExpense(req, id(req))
  noContent(res)
}
export const reviewExpense = async (req, res) => res.json({ expense: await finance.reviewExpense(req, id(req), req.body) })
export const reimburseExpense = async (req, res) => res.json({ expense: await finance.reimburseExpense(req, id(req), req.body) })
export const addReceipt = async (req, res) =>
  res.status(201).json({ receipt: await finance.addReceipt(req, id(req), q(req), req.get('X-File-Type'), req.body) })
export const getReceipt = async (req, res) => sendFile(res, await finance.getReceipt(req, id(req)), req.query.download !== '1')
export const deleteReceipt = async (req, res) => {
  await finance.deleteReceipt(req, id(req))
  noContent(res)
}

// Vendor bills
export const listBills = async (req, res) => res.json({ bills: await finance.listBills(req, q(req)) })
export const billsCsv = async (req, res) => sendCsv(res, 'vendor-bills.csv', await finance.billsCsv(req, q(req)))
export const getBill = async (req, res) => res.json({ bill: await finance.getBill(req, id(req)) })
export const createBill = async (req, res) => res.status(201).json({ bill: await finance.createBill(req, req.body) })
export const updateBill = async (req, res) => res.json({ bill: await finance.updateBill(req, id(req), req.body) })
export const cancelBill = async (req, res) => res.json({ bill: await finance.cancelBill(req, id(req)) })
export const deleteBill = async (req, res) => {
  await finance.deleteBill(req, id(req))
  noContent(res)
}
export const addBillPayment = async (req, res) => res.json({ bill: await finance.addBillPayment(req, id(req), req.body) })
export const deleteBillPayment = async (req, res) => res.json({ bill: await finance.deleteBillPayment(req, id(req)) })
export const addBillFile = async (req, res) => res.status(201).json({ file: await finance.addBillFile(req, id(req), q(req), req.get('X-File-Type'), req.body) })
export const getBillFile = async (req, res) => sendFile(res, await finance.getBillFile(req, id(req)), req.query.download !== '1')
export const deleteBillFile = async (req, res) => {
  await finance.deleteBillFile(req, id(req))
  noContent(res)
}

// Budgets & billing
export const listBudgets = async (req, res) => res.json({ budgets: await finance.listBudgets(req) })
export const setBudgets = async (req, res) => res.json({ budgets: await finance.setBudgets(req, req.body) })
export const setProjectBudget = async (req, res) => res.json(await finance.setProjectBudget(req, id(req), req.body))
export const billToClient = async (req, res) => res.status(201).json({ invoice: await finance.billToClient(req, req.body) })
