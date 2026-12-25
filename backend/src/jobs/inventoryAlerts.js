import { runExpiryAlerts } from '../services/inventoryAlerts.js'
import { recordError } from '../services/systemError.service.js'

// Checks for batches about to expire once an hour (and shortly after start-up). Each batch is
// emailed once (InventoryAlertLog), so running it often or on several servers is safe.

const EVERY_MS = 60 * 60 * 1000

export const startInventoryAlertJob = () => {
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const sent = await runExpiryAlerts()
      if (sent) console.log(`[inventory] emailed ${sent} expiring batch${sent === 1 ? '' : 'es'}`)
    } catch (err) {
      console.error('[inventory] expiry check failed:', err.message)
      recordError('job', 'inventory alerts', err)
    } finally {
      running = false
    }
  }
  const first = setTimeout(tick, 30 * 1000)
  const interval = setInterval(tick, EVERY_MS)
  return () => {
    clearTimeout(first)
    clearInterval(interval)
  }
}
