import { z } from 'zod'
import { isPushEndpoint } from '../libs/push.js'
import { KINDS } from '../services/notification.service.js'
import { isValidTimeZone } from '../utils/recurrence.js'

const endpoint = z.string().max(2000).refine(isPushEndpoint, 'This browser’s push service isn’t supported')

export const readSchema = z.object({ id: z.uuid().optional() })

export const settingsSchema = z
  .object({
    mutedKinds: z.array(z.enum(KINDS)).max(KINDS.length).transform((list) => [...new Set(list)]),
    timeZone: z.string().max(100).refine(isValidTimeZone, 'Unknown time zone'),
  })
  .partial()

export const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})

export const unsubscribeSchema = z.object({ endpoint: z.string().max(2000) })
