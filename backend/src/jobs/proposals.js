import { runProposalJob } from '../services/proposal.service.js'
import { recordError } from '../services/systemError.service.js'

// Hourly: proposals past their valid-until date become expired, and owners are reminded (email plus a
// CRM follow-up) when a client hasn't answered after the organization's reminder days. Each proposal
// is claimed before it's handled, so several servers never act twice.

const EVERY_MS = 60 * 60 * 1000

export const startProposalJob = () => {
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const { expired, reminded } = await runProposalJob()
      if (expired || reminded) console.log(`[proposals] ${expired} expired, ${reminded} reminder${reminded === 1 ? '' : 's'} sent`)
    } catch (err) {
      console.error('[proposals] job failed:', err.message)
      recordError('job', 'proposals', err)
    } finally {
      running = false
    }
  }
  const first = setTimeout(tick, 45 * 1000)
  const interval = setInterval(tick, EVERY_MS)
  return () => {
    clearTimeout(first)
    clearInterval(interval)
  }
}
