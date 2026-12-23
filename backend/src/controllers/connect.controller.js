import * as connect from '../services/connect.service.js'
import { openStream } from '../services/connectRealtime.js'

const id = (req) => req.validated.params.id
const q = (req) => req.validated?.query ?? {}
const noContent = (res) => res.status(204).end()

export const events = (req, res) => openStream(req, res)

export const bootstrap = async (req, res) => res.json(await connect.bootstrap(req))
export const unread = async (req, res) => res.json(await connect.unreadSummary(req))

export const getSettings = async (req, res) => res.json({ settings: await connect.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await connect.updateSettings(req, req.body) })

export const browse = async (req, res) => res.json({ channels: await connect.browseChannels(req, q(req)) })
export const createChannel = async (req, res) => res.status(201).json({ channel: await connect.createChannel(req, req.body) })
export const openDirect = async (req, res) => res.json({ channel: await connect.openDirect(req, req.body) })
export const getChannel = async (req, res) => res.json({ channel: await connect.getChannel(req, id(req)) })
export const updateChannel = async (req, res) => res.json({ channel: await connect.updateChannel(req, id(req), req.body) })
export const archive = async (req, res) => res.json({ channel: await connect.setArchived(req, id(req), req.body.archived) })
export const removeChannel = async (req, res) => {
  await connect.removeChannel(req, id(req))
  noContent(res)
}
export const join = async (req, res) => res.json({ channel: await connect.join(req, id(req)) })
export const leave = async (req, res) => {
  await connect.leave(req, id(req))
  noContent(res)
}
export const addMembers = async (req, res) => res.json({ channel: await connect.addMembers(req, id(req), req.body) })
export const removeMember = async (req, res) => {
  const channel = await connect.removeMember(req, id(req), req.validated.params.userId)
  res.json({ channel: channel ?? null })
}
export const setMemberAdmin = async (req, res) =>
  res.json({ channel: await connect.setMemberAdmin(req, id(req), req.validated.params.userId, req.body.isAdmin) })
export const updateMembership = async (req, res) => res.json(await connect.updateMembership(req, id(req), req.body))
export const markRead = async (req, res) => res.json(await connect.markRead(req, id(req)))
export const typing = async (req, res) => {
  await connect.typing(req, id(req), req.body)
  noContent(res)
}

export const listMessages = async (req, res) => res.json(await connect.listMessages(req, id(req), q(req)))
export const postMessage = async (req, res) => res.status(201).json({ message: await connect.postMessage(req, id(req), req.body) })
export const pins = async (req, res) => res.json({ messages: await connect.pins(req, id(req)) })
export const files = async (req, res) => res.json({ files: await connect.files(req, id(req)) })

export const thread = async (req, res) => res.json(await connect.getThread(req, id(req)))
export const editMessage = async (req, res) => res.json(await connect.editMessage(req, id(req), req.body))
export const deleteMessage = async (req, res) => {
  await connect.deleteMessage(req, id(req))
  noContent(res)
}
export const react = async (req, res) => res.json(await connect.toggleReaction(req, id(req), req.body))
export const pin = async (req, res) => res.json(await connect.setPinned(req, id(req), req.body.pinned))
export const save = async (req, res) => res.json(await connect.setSaved(req, id(req), req.body.saved))

export const saved = async (req, res) => res.json({ messages: await connect.saved(req) })
export const activity = async (req, res) => res.json({ messages: await connect.activity(req) })
export const search = async (req, res) => res.json(await connect.search(req, q(req)))

export const uploadFile = async (req, res) =>
  res.status(201).json({ file: await connect.uploadFile(req, q(req), req.get('X-File-Type'), req.body) })

export const downloadFile = async (req, res) => {
  const file = await connect.downloadFile(req, id(req))
  const download = req.query.download === '1' || !file.inline
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // HTML / SVG / scripts are refused at upload; this keeps anything else from running scripts anyway.
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; object-src 'self'; style-src 'unsafe-inline'")
  res.setHeader('Cache-Control', 'private, max-age=3600')
  res.send(file.content)
}

export const setStatus = async (req, res) => res.json(await connect.setStatus(req, req.body))
