// Invoice arithmetic and Indian GST details, kept free of database access.

const num = (d) => (d == null ? 0 : Number(d))
export const round2 = (n) => Math.round(n * 100) / 100

// States and union territories with their GST state codes (first two digits of a GSTIN).
export const STATES = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
  ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'],
]
export const OUTSIDE_INDIA = 'Outside India'
export const STATE_NAMES = [...STATES.map(([, n]) => n), OUTSIDE_INDIA]
const byName = new Map(STATES.map(([c, n]) => [n.toLowerCase(), c]))

export const stateCode = (name) => (name ? (byName.get(String(name).trim().toLowerCase()) ?? null) : null)
/** The state a GSTIN belongs to (its first two digits). */
export const stateFromGstin = (gstin) => (gstin ? (STATES.find(([c]) => c === String(gstin).slice(0, 2))?.[1] ?? null) : null)
/** A known state name in its usual spelling, or null. */
export const canonicalState = (name) => (name ? (STATE_NAMES.find((n) => n.toLowerCase() === String(name).trim().toLowerCase()) ?? null) : null)

/** Same state as the seller → CGST + SGST; otherwise (or outside India) → IGST. */
export const isIntraState = (sellerState, placeOfSupply) =>
  !!sellerState && !!placeOfSupply && placeOfSupply !== OUTSIDE_INDIA && sellerState.trim().toLowerCase() === placeOfSupply.trim().toLowerCase()

/**
 * Line amounts and totals. Discount comes off before GST; GST is split per line; the total is rounded
 * to the rupee (roundOff is the difference).
 */
export const priceInvoice = (items, intra) => {
  const lines = items.map((i) => {
    const base = round2(num(i.quantity) * num(i.rate))
    const discount = round2((base * num(i.discountPct)) / 100)
    const taxable = round2(base - discount)
    const rate = num(i.gstRate)
    const cgst = intra ? round2((taxable * rate) / 200) : 0
    const sgst = intra ? round2((taxable * rate) / 200) : 0
    const igst = intra ? 0 : round2((taxable * rate) / 100)
    return { ...i, base, discount, taxable, cgst, sgst, igst, total: round2(taxable + cgst + sgst + igst) }
  })
  const sum = (k) => round2(lines.reduce((s, l) => s + l[k], 0))
  // Tax by rate (and HSN), as the tax summary on a GST invoice shows it.
  const groups = new Map()
  for (const l of lines) {
    const key = `${l.hsn ?? ''}|${num(l.gstRate)}`
    const g = groups.get(key) ?? { hsn: l.hsn ?? null, rate: num(l.gstRate), taxable: 0, cgst: 0, sgst: 0, igst: 0 }
    g.taxable = round2(g.taxable + l.taxable)
    g.cgst = round2(g.cgst + l.cgst)
    g.sgst = round2(g.sgst + l.sgst)
    g.igst = round2(g.igst + l.igst)
    groups.set(key, g)
  }
  const exact = round2(sum('taxable') + sum('cgst') + sum('sgst') + sum('igst'))
  const total = Math.round(exact)
  return {
    intra,
    lines,
    subtotal: sum('base'),
    discountTotal: sum('discount'),
    taxableTotal: sum('taxable'),
    cgst: sum('cgst'),
    sgst: sum('sgst'),
    igst: sum('igst'),
    roundOff: round2(total - exact),
    total,
    taxSummary: [...groups.values()].sort((a, b) => a.rate - b.rate || String(a.hsn).localeCompare(String(b.hsn))),
  }
}

/** Indian financial year of a date: April to March, e.g. "2026-27". */
export const financialYear = (iso) => {
  const [y, m] = iso.split('-').map(Number)
  const start = m >= 4 ? y : y - 1
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

/** Money still due on an invoice. */
export const balanceOf = (inv) => round2(num(inv.total) - num(inv.amountPaid) - num(inv.tdsTotal) - num(inv.creditedTotal))

/** The status after payments / credit notes change (drafts and cancelled invoices stay as they are). */
export const statusFor = (inv) => {
  if (inv.status === 'draft' || inv.status === 'cancelled') return inv.status
  const balance = balanceOf(inv)
  if (balance <= 0.005) return 'paid'
  return num(inv.amountPaid) + num(inv.tdsTotal) + num(inv.creditedTotal) > 0 ? 'partially_paid' : 'sent'
}
