import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OUTSIDE_INDIA, balanceOf, financialYear, isIntraState, priceInvoice, stateFromGstin, statusFor } from '../src/services/invoiceCalc.js'

const item = (over) => ({ quantity: 1, rate: 1000, discountPct: 0, gstRate: 18, hsn: '9983', ...over })

test('same state is CGST + SGST; another state or country is IGST', () => {
  assert.equal(isIntraState('Maharashtra', ' maharashtra '), true)
  assert.equal(isIntraState('Maharashtra', 'Karnataka'), false)
  assert.equal(isIntraState(OUTSIDE_INDIA, OUTSIDE_INDIA), false)
  const intra = priceInvoice([item()], true)
  assert.deepEqual([intra.cgst, intra.sgst, intra.igst, intra.total], [90, 90, 0, 1180])
  const inter = priceInvoice([item()], false)
  assert.deepEqual([inter.cgst, inter.sgst, inter.igst, inter.total], [0, 0, 180, 1180])
})

test('discount comes off before GST', () => {
  const p = priceInvoice([item({ quantity: 2, discountPct: 10 })], false)
  assert.deepEqual([p.subtotal, p.discountTotal, p.taxableTotal, p.igst, p.total], [2000, 200, 1800, 324, 2124])
})

test('the total is rounded to the rupee and adds up with the round-off', () => {
  const p = priceInvoice([item({ rate: 99.99 }), item({ rate: 33.33, gstRate: 5 })], true)
  assert.ok(Number.isInteger(p.total))
  assert.ok(Math.abs(p.taxableTotal + p.cgst + p.sgst + p.roundOff - p.total) < 0.005)
})

test('the tax summary groups by HSN and rate', () => {
  const p = priceInvoice([item(), item({ rate: 500 }), item({ gstRate: 5 })], false)
  assert.deepEqual(p.taxSummary.map((g) => [g.rate, g.taxable, g.igst]), [[5, 1000, 50], [18, 1500, 270]])
})

test('the financial year runs April to March', () => {
  assert.equal(financialYear('2027-03-31'), '2026-27')
  assert.equal(financialYear('2027-04-01'), '2027-28')
  assert.equal(financialYear('2099-04-01'), '2099-00')
})

test('the state comes from the GSTIN', () => {
  assert.equal(stateFromGstin('27ABCDE1234F1Z5'), 'Maharashtra')
  assert.equal(stateFromGstin(null), null)
})

test('balance and status count payments, TDS and credit notes', () => {
  const inv = { status: 'sent', total: 1180, amountPaid: 0, tdsTotal: 0, creditedTotal: 0 }
  assert.equal(statusFor(inv), 'sent')
  assert.equal(statusFor({ ...inv, amountPaid: 500 }), 'partially_paid')
  assert.equal(balanceOf({ ...inv, amountPaid: 1000, tdsTotal: 100, creditedTotal: 80 }), 0)
  assert.equal(statusFor({ ...inv, amountPaid: 1080, tdsTotal: 100 }), 'paid')
  assert.equal(statusFor({ ...inv, status: 'draft', amountPaid: 1180 }), 'draft')
})
