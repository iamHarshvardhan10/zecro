import crypto from 'node:crypto'
import prisma from '../libs/prisma.js'

// Failures shown on the admin's System health page, counted per kind of failure.
// Only where it happened and what type of error it was are kept. Not the message: Prisma's quote the
// data being saved, and mail servers' quote addresses.

const locationOf = (err) => {
  const frame = String(err?.stack ?? '').split('\n').find((l) => /[\\/]src[\\/]/.test(l) && !l.includes('node_modules'))
  const match = frame && /(src[\\/][\w\\/.-]+:\d+)/.exec(frame)
  return match ? match[1].replaceAll('\\', '/') : null
}

/** Fire-and-forget; never throws, so it can't make a failure worse. kind: server | job | email */
export const recordError = async (kind, source, err) => {
  try {
    const error = [err?.name ?? 'Error', err?.code, err?.responseCode].filter(Boolean).join(' ').slice(0, 100)
    const location = locationOf(err)
    const fingerprint = crypto.createHash('sha256').update([kind, source, error, location].join('|')).digest('hex')
    await prisma.systemError.upsert({
      where: { fingerprint },
      create: { fingerprint, kind, source: source.slice(0, 200), error, location },
      update: { count: { increment: 1 }, lastSeenAt: new Date() },
    })
  } catch (failure) {
    console.error('[errors] could not record:', failure.code ?? failure.name)
  }
}
