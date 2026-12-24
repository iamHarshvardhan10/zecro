import * as meet from '../services/meet.service.js'
import { openStream } from '../services/meetRealtime.js'

const id = (req) => req.validated.params.id
const code = (req) => req.validated.params.code
const noContent = (res) => res.status(204).end()

// ---------- Team: /api/meetings ----------

export const list = async (req, res) => res.json({ meetings: await meet.list(req, req.validated.query) })
export const options = async (req, res) => res.json(await meet.options(req))
export const get = async (req, res) => res.json({ meeting: await meet.get(req, id(req)) })
export const create = async (req, res) => res.status(201).json(await meet.create(req, req.body))
export const update = async (req, res) => res.json(await meet.update(req, id(req), req.body))
export const addInvitees = async (req, res) => res.json(await meet.addInvitees(req, id(req), req.body))
export const removeInvitee = async (req, res) => res.json({ meeting: await meet.removeInvitee(req, id(req), req.validated.params.inviteeId) })
export const resend = async (req, res) => res.json(await meet.resendInvites(req, id(req)))
export const cancel = async (req, res) => res.json({ meeting: await meet.cancel(req, id(req), req.body) })
export const remove = async (req, res) => {
  await meet.remove(req, id(req))
  noContent(res)
}
export const notes = async (req, res) => res.json(await meet.updateNotes(req, id(req), req.body))
export const transcript = async (req, res) => {
  const file = await meet.transcriptText(req, id(req))
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`)
  res.send(file.content)
}

export const startRecording = async (req, res) => res.status(201).json(await meet.startRecording(req, id(req)))
export const addChunk = async (req, res) =>
  res.json(await meet.addChunk(req, id(req), req.validated.params.recordingId, req.validated.query.seq, req.body))
export const finishRecording = async (req, res) => res.json(await meet.finishRecording(req, id(req), req.validated.params.recordingId, req.body))
export const recordingFile = async (req, res) => {
  const file = await meet.recordingForDownload(req, req.validated.params.recordingId)
  // sendFile answers Range requests, so the video can be scrubbed without downloading it all.
  res.sendFile(file.path, {
    headers: {
      'Content-Type': file.contentType,
      'Content-Disposition': `${req.query.download === '1' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
export const deleteRecording = async (req, res) => {
  await meet.deleteRecording(req, req.validated.params.recordingId)
  noContent(res)
}

// ---------- The room: /api/public/meet/:code ----------

const visit = (req) => meet.visit(code(req), req.get('X-Meet-Participant'), req.get('X-Meet-Token'))

export const preview = async (req, res) => res.json(await meet.preview(req.user, code(req)))
export const join = async (req, res) => res.status(201).json(await meet.join(req.user, code(req), req.body))
export const events = async (req, res) => {
  const { p, t } = req.validated.query
  const participant = await meet.visit(code(req), p, t)
  openStream(req, res, participant)
}
export const enter = async (req, res) => res.json(await meet.enter(await visit(req)))
export const signal = async (req, res) => {
  await meet.relaySignal(await visit(req), req.body)
  noContent(res)
}
const action = (fn) => async (req, res) => {
  await fn(await visit(req), req.body)
  noContent(res)
}
export const media = action(meet.setMedia)
export const chat = action(meet.chat)
export const caption = action(meet.caption)
export const reaction = action(meet.react)
export const transcription = action(meet.setTranscribing)
export const lobby = action(meet.setLobby)
export const admit = action(meet.admit)
export const removeParticipant = action(meet.removeParticipant)
export const leave = action(meet.leave)
export const end = async (req, res) => {
  await meet.endForAll(await visit(req), req.user)
  noContent(res)
}
