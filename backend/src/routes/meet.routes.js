import express, { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import env from '../config/env.js'
import * as meet from '../controllers/meet.controller.js'
import { requireAuth } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { loadAuthUser } from '../services/auth.service.js'
import { MAX_CHUNK } from '../services/meet.service.js'
import { verifyAuthToken } from '../utils/tokens.js'
import {
  admitSchema,
  cancelSchema,
  captionSchema,
  chatSchema,
  chunkQuery,
  codeParam,
  createSchema,
  finishSchema,
  inviteeParam,
  inviteesSchema,
  joinSchema,
  listQuery,
  mediaSchema,
  meetingIdParam,
  notesSchema,
  reactionSchema,
  recordingIdParam,
  recordingParam,
  removeSchema,
  signalSchema,
  toggleSchema,
  updateSchema,
  visitQuery,
} from '../validations/meet.validation.js'

// ---------- Signed-in team: /api/meetings ----------
// Every member can hold meetings; what they see is decided in meet.service.js.

export const meetingRoutes = Router()
const id = validate(meetingIdParam, 'params')

meetingRoutes.use(requireAuth)
meetingRoutes.get('/', validate(listQuery, 'query'), meet.list)
meetingRoutes.get('/options', meet.options)
meetingRoutes.post('/', validate(createSchema), meet.create)
meetingRoutes.get('/recordings/:recordingId/file', validate(recordingIdParam, 'params'), meet.recordingFile)
meetingRoutes.delete('/recordings/:recordingId', validate(recordingIdParam, 'params'), meet.deleteRecording)
meetingRoutes.get('/:id', id, meet.get)
meetingRoutes.patch('/:id', id, validate(updateSchema), meet.update)
meetingRoutes.delete('/:id', id, meet.remove)
meetingRoutes.post('/:id/invitees', id, validate(inviteesSchema), meet.addInvitees)
meetingRoutes.delete('/:id/invitees/:inviteeId', validate(inviteeParam, 'params'), meet.removeInvitee)
meetingRoutes.post('/:id/resend', id, meet.resend)
meetingRoutes.post('/:id/cancel', id, validate(cancelSchema), meet.cancel)
meetingRoutes.put('/:id/notes', id, validate(notesSchema), meet.notes)
meetingRoutes.get('/:id/transcript.txt', id, meet.transcript)
meetingRoutes.post('/:id/recordings', id, meet.startRecording)
// A recording piece is the raw body (video/webm), sent every few seconds while recording.
meetingRoutes.post(
  '/:id/recordings/:recordingId/chunks',
  validate(recordingParam, 'params'),
  validate(chunkQuery, 'query'),
  express.raw({ type: '*/*', limit: MAX_CHUNK }),
  meet.addChunk,
)
meetingRoutes.post('/:id/recordings/:recordingId/finish', validate(recordingParam, 'params'), validate(finishSchema), meet.finishRecording)

// ---------- The meeting room, for anyone with the link: /api/public/meet/:code ----------
// A signed-in member of the meeting's organization is recognised (and skips the lobby); everyone
// else is a guest. Every call after joining carries the visit's id and secret (X-Meet-* headers, or
// ?p=&t= for the event stream, which can't send headers).

export const publicMeetRoutes = Router()
const code = validate(codeParam, 'params')
const byIp = (limit, minutes) =>
  rateLimit({ windowMs: minutes * 60 * 1000, limit, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many requests, please slow down' } })

const optionalUser = async (req, res, next) => {
  const userId = verifyAuthToken(req.cookies?.[env.COOKIE_NAME])
  if (userId) {
    const user = await loadAuthUser(userId).catch(() => null)
    if (user?.isActive) req.user = user
  }
  next()
}

publicMeetRoutes.use(optionalUser)
publicMeetRoutes.get('/:code', byIp(120, 5), code, meet.preview)
publicMeetRoutes.post('/:code/join', byIp(20, 10), code, validate(joinSchema), meet.join)
publicMeetRoutes.get('/:code/events', code, validate(visitQuery, 'query'), meet.events)
publicMeetRoutes.post('/:code/enter', code, meet.enter)
// Connection set-up is chatty at the start (many ICE candidates), so it gets a generous limit.
publicMeetRoutes.post('/:code/signal', byIp(3000, 5), code, validate(signalSchema), meet.signal)
publicMeetRoutes.post('/:code/media', byIp(600, 5), code, validate(mediaSchema), meet.media)
publicMeetRoutes.post('/:code/chat', byIp(200, 5), code, validate(chatSchema), meet.chat)
publicMeetRoutes.post('/:code/caption', byIp(1200, 5), code, validate(captionSchema), meet.caption)
publicMeetRoutes.post('/:code/reaction', byIp(200, 5), code, validate(reactionSchema), meet.reaction)
publicMeetRoutes.post('/:code/transcription', code, validate(toggleSchema), meet.transcription)
publicMeetRoutes.post('/:code/lobby', code, validate(toggleSchema), meet.lobby)
publicMeetRoutes.post('/:code/admit', code, validate(admitSchema), meet.admit)
publicMeetRoutes.post('/:code/remove', code, validate(removeSchema), meet.removeParticipant)
publicMeetRoutes.post('/:code/leave', code, meet.leave)
publicMeetRoutes.post('/:code/end', code, meet.end)
