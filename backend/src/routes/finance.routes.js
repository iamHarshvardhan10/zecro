import express, { Router } from 'express'
import * as finance from '../controllers/finance.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { MAX_FILE_BYTES } from '../services/finance.service.js'
import {
  billCreateSchema,
  billListQuery,
  billPaymentSchema,
  billToClientSchema,
  billUpdateSchema,
  budgetsSchema,
  expenseCreateSchema,
  expenseListQuery,
  expenseUpdateSchema,
  fileQuery,
  idParam,
  periodQuery,
  projectBudgetSchema,
  reimburseSchema,
  reviewSchema,
} from '../validations/finance.validation.js'

// Finance. Every member can claim expenses; finance.view sees everything and the reports;
// finance.manage records, approves and pays (see finance.service.js).
const router = Router()
const id = validate(idParam, 'params')
const view = requirePermission('finance.view')
const manage = requirePermission('finance.view', 'finance.manage')
const raw = express.raw({ type: 'application/octet-stream', limit: MAX_FILE_BYTES + 1024 })

router.use(requireAuth)

// Everyone: options and their own claims
router.get('/options', finance.options)
router.get('/expenses', validate(expenseListQuery, 'query'), finance.listExpenses)
router.post('/expenses', validate(expenseCreateSchema), finance.createExpense)
router.patch('/expenses/:id', id, validate(expenseUpdateSchema), finance.updateExpense)
router.delete('/expenses/:id', id, finance.deleteExpense)
router.post('/expenses/:id/receipts', id, validate(fileQuery, 'query'), raw, finance.addReceipt)
router.get('/receipts/:id', id, finance.getReceipt)
router.delete('/receipts/:id', id, finance.deleteReceipt)

// Approving and paying claims
router.post('/expenses/:id/review', manage, id, validate(reviewSchema), finance.reviewExpense)
router.post('/expenses/:id/reimburse', manage, id, validate(reimburseSchema), finance.reimburseExpense)
router.get('/expenses.csv', view, validate(expenseListQuery, 'query'), finance.expensesCsv)

// Reports
router.get('/overview', view, validate(periodQuery, 'query'), finance.overview)
router.get('/ledger', view, validate(periodQuery, 'query'), finance.ledger)
router.get('/ledger.csv', view, validate(periodQuery, 'query'), finance.ledgerCsv)
router.get('/monthly', view, finance.monthly)
router.get('/projects/:id', view, id, finance.project)
router.put('/projects/:id/budget', manage, id, validate(projectBudgetSchema), finance.setProjectBudget)
router.get('/clients/:id', view, id, finance.client)

// Vendor bills
router.get('/bills', view, validate(billListQuery, 'query'), finance.listBills)
router.get('/bills.csv', view, validate(billListQuery, 'query'), finance.billsCsv)
router.post('/bills', manage, validate(billCreateSchema), finance.createBill)
router.get('/bills/:id', view, id, finance.getBill)
router.patch('/bills/:id', manage, id, validate(billUpdateSchema), finance.updateBill)
router.post('/bills/:id/cancel', manage, id, finance.cancelBill)
router.delete('/bills/:id', manage, id, finance.deleteBill)
router.post('/bills/:id/payments', manage, id, validate(billPaymentSchema), finance.addBillPayment)
router.delete('/bill-payments/:id', manage, id, finance.deleteBillPayment)
router.post('/bills/:id/files', manage, id, validate(fileQuery, 'query'), raw, finance.addBillFile)
router.get('/bill-files/:id', view, id, finance.getBillFile)
router.delete('/bill-files/:id', manage, id, finance.deleteBillFile)

// Budgets and billing costs to clients
router.get('/budgets', view, finance.listBudgets)
router.put('/budgets', manage, validate(budgetsSchema), finance.setBudgets)
router.post('/bill-to-client', manage, requirePermission('invoices.manage'), validate(billToClientSchema), finance.billToClient)

export default router
