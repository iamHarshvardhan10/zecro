import { z } from 'zod'
import { APP_EVENTS } from '../services/connect.service.js'
import { optionalText } from './common.validation.js'

const uuid = z.uuid({ error: 'Invalid id' })
const userIds = z.array(uuid).max(200)

export const channelIdParam = z.object({ id: uuid })
export const memberParam = z.object({ id: uuid, userId: uuid })

export const channelCreateSchema = z.object({
  name: z.string().trim().min(1, 'Name the channel').max(80),
  kind: z.enum(['public', 'private']).default('public'),
  topic: optionalText(250),
  description: optionalText(1000),
  memberIds: userIds.optional(),
})

export const channelUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  topic: optionalText(250),
  description: optionalText(1000),
  kind: z.enum(['public', 'private']).optional(),
})

export const archiveSchema = z.object({ archived: z.boolean() })
export const directSchema = z.object({ userIds: z.array(uuid).min(1, 'Choose someone to message').max(20) })
export const membersSchema = z.object({ userIds: userIds.min(1, 'Choose who to add') })
export const memberAdminSchema = z.object({ isAdmin: z.boolean() })
export const membershipSchema = z
  .object({ muted: z.boolean().optional(), starred: z.boolean().optional() })
  .refine((v) => v.muted !== undefined || v.starred !== undefined, 'Nothing to change')

export const browseQuery = z.object({ archived: z.stringbool().optional() })

export const messagesQuery = z.object({
  before: z.iso.datetime().optional(),
  after: z.iso.datetime().optional(),
  around: uuid.optional(),
  limit: z.coerce.number().int().min(2).max(100).default(50),
})

export const messageCreateSchema = z.object({
  body: z.string().max(4000, 'Messages can be at most 4000 characters').default(''),
  parentId: uuid.nullish(),
  alsoInChannel: z.boolean().optional(),
  attachmentIds: z.array(uuid).max(10, 'Attach at most 10 files').default([]),
})

export const messageUpdateSchema = z.object({ body: z.string().max(4000) })
export const reactionSchema = z.object({ emoji: z.string().trim().min(1).max(32) })
export const pinSchema = z.object({ pinned: z.boolean() })
export const saveSchema = z.object({ saved: z.boolean() })
export const typingSchema = z.object({ parentId: uuid.nullish() })

export const searchQuery = z.object({
  q: z.string().max(200).default(''),
  channelId: uuid.optional(),
  userId: uuid.optional(),
})

export const fileQuery = z.object({ name: z.string().trim().min(1, 'The file needs a name').max(200) })

export const statusSchema = z.object({
  statusEmoji: optionalText(16),
  statusText: optionalText(100),
  statusUntil: z.iso.datetime().nullish(),
  dndUntil: z.iso.datetime().nullish(),
})

export const settingsSchema = z.object({
  enabled: z.boolean().optional(),
  membersCanCreate: z.boolean().optional(),
  updatesChannelId: uuid.nullish(),
  updateEvents: z.array(z.enum(APP_EVENTS)).optional(),
})
