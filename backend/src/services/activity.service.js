import prisma from '../libs/prisma.js'

// Fire-and-forget audit trail entry; a logging failure never breaks the request.
export const logActivity = async ({ organizationId, actorId = null, action, target }, db = prisma) => {
  try {
    await db.activity.create({ data: { organizationId, actorId, action, target } })
  } catch (err) {
    console.error('[activity] failed to log:', err.message)
  }
}
