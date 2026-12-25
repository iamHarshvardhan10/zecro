import { runInvoiceJob } from '../services/invoiceOps.service.js'
import { recordError } from '../services/systemError.service.js'

// Hourly: makes recurring invoices that are due (and emails them when set to), and sends overdue
// reminders to clients. Each schedule date and each reminder step is claimed before it's handled, so
// running often, or on several servers, never doubles anything.

const EVERY_MS = 60 * 60 * 1000

export const startInvoiceJob = () => {
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const { created, reminded } = await runInvoiceJob()
      if (created || reminded) console.log(`[invoices] ${created} recurring invoice${created === 1 ? '' : 's'} made, ${reminded} reminder${reminded === 1 ? '' : 's'} sent`)
    } catch (err) {
      console.error('[invoices] job failed:', err.message)
      recordError('job', 'invoices', err)
    } finally {
      running = false
    }
  }
  const first = setTimeout(tick, 60 * 1000)
  const interval = setInterval(tick, EVERY_MS)
  return () => {
    clearTimeout(first)
    clearInterval(interval)
  }
}
