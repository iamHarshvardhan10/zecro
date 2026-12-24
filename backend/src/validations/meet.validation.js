import { z } from 'zod'
import { emailField, optionalText } from './common.validation.js'

const uuid = z.uuid({ error: 'Invalid id' })
const when = z.iso.datetime({ offset: true }).nullish()
const guest = z.object({ email: emailField, name: optionalText(100) })

export const meetingIdParam = z.object({ id: uuid })
export const inviteeParam = z.object({ id: uuid, inviteeId: uuid })
export const recordingParam = z.object({ id: uuid, recordingId: uuid })
export const recordingIdParam = z.object({ recordingId: uuid })
export const codeParam = z.object({ code: z.string().regex(/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/, 'Invalid meeting link') })

export const listQuery = z.object({
  filter: z.enum(['upcoming', 'past', 'recorded', 'all']).default('upcoming'),
  clientId: uuid.optional(),
  q: z.string().trim().max(100).optional(),
})

const timing = (v) => !v.scheduledStart || !v.scheduledEnd || new Date(v.scheduledEnd) > new Date(v.scheduledStart)

export const createSchema = z
  .object({
    title: z.string().trim().min(1, 'Give the meeting a title').max(200),
    description: optionalText(4000),
    clientId: uuid.nullish(),
    dealId: uuid.nullish(),
    scheduledStart: when,
    scheduledEnd: when,
    timeZone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
    memberIds: z.array(uuid).max(100).default([]),
    guests: z.array(guest).max(50).default([]),
    lobby: z.boolean().default(true),
    sendInvites: z.boolean().default(true),
    addToCalendar: z.boolean().default(true),
  })
  .refine(timing, { message: 'The meeting must end after it starts', path: ['scheduledEnd'] })

export const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: optionalText(4000),
    clientId: uuid.nullish(),
    dealId: uuid.nullish(),
    scheduledStart: when,
    scheduledEnd: when,
    timeZone: z.string().trim().min(1).max(64).optional(),
    lobby: z.boolean().optional(),
    notifyInvitees: z.boolean().default(false),
  })
  .refine(timing, { message: 'The meeting must end after it starts', path: ['scheduledEnd'] })

export const inviteesSchema = z.object({
  memberIds: z.array(uuid).max(100).default([]),
  guests: z.array(guest).max(50).default([]),
  sendInvites: z.boolean().default(true),
})
export const cancelSchema = z.object({ notify: z.boolean().default(true) })
export const notesSchema = z.object({ notes: z.string().max(20000).transform((v) => v.trim() || null) })
export const chunkQuery = z.object({ seq: z.coerce.number().int().min(0) })
export const finishSchema = z.object({ durationSeconds: z.number().int().min(0).max(86400).optional() })

// ---------- The room ----------

export const joinSchema = z.object({ name: z.string().trim().min(1, 'Enter your name').max(80), email: emailField.optional().or(z.literal('').transform(() => undefined)) })
export const visitQuery = z.object({ p: uuid, t: z.string().min(10).max(100) })
export const signalSchema = z.object({ to: uuid, data: z.record(z.string(), z.unknown()) })
export const mediaSchema = z.object({ audio: z.boolean().optional(), video: z.boolean().optional(), screen: z.boolean().optional(), hand: z.boolean().optional() })
export const chatSchema = z.object({ body: z.string().trim().min(1).max(2000) })
export const captionSchema = z.object({ text: z.string().trim().min(1).max(1000), final: z.boolean().default(true) })
export const reactionSchema = z.object({ emoji: z.string().trim().min(1).max(16) })
export const toggleSchema = z.object({ on: z.boolean() })
export const admitSchema = z.object({ participantId: uuid, allow: z.boolean() })
export const removeSchema = z.object({ participantId: uuid })
