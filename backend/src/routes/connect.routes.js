import express, { Router } from 'express'
import * as connect from '../controllers/connect.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { MAX_FILE_BYTES } from '../services/connect.service.js'
import {
  archiveSchema,
  browseQuery,
  channelCreateSchema,
  channelIdParam,
  channelUpdateSchema,
  directSchema,
  fileQuery,
  memberAdminSchema,
  memberParam,
  membersSchema,
  membershipSchema,
  messageCreateSchema,
  messageUpdateSchema,
  messagesQuery,
  pinSchema,
  reactionSchema,
  saveSchema,
  searchQuery,
  settingsSchema,
  statusSchema,
  typingSchema,
} from '../validations/connect.validation.js'

// Zecroo Connect, the organization's team chat. Every member can use it while it's turned on;
// connect.manage changes its settings (see connect.service.js for the rules).
const router = Router()
router.use(requireAuth)

const id = validate(channelIdParam, 'params')
const manage = requirePermission('connect.manage')

// Live events (Server-Sent Events) and the app sidebar badge
router.get('/events', connect.events)
router.get('/unread', connect.unread)
router.get('/bootstrap', connect.bootstrap)

// Settings → Integrations → Zecroo Connect
router.get('/settings', manage, connect.getSettings)
router.put('/settings', manage, validate(settingsSchema), connect.updateSettings)

// Channels & direct messages
router.get('/channels', validate(browseQuery, 'query'), connect.browse)
router.post('/channels', validate(channelCreateSchema), connect.createChannel)
router.post('/direct', validate(directSchema), connect.openDirect)
router.get('/channels/:id', id, connect.getChannel)
router.patch('/channels/:id', id, validate(channelUpdateSchema), connect.updateChannel)
router.post('/channels/:id/archive', id, validate(archiveSchema), connect.archive)
router.delete('/channels/:id', id, connect.removeChannel)
router.post('/channels/:id/join', id, connect.join)
router.post('/channels/:id/leave', id, connect.leave)
router.post('/channels/:id/members', id, validate(membersSchema), connect.addMembers)
router.delete('/channels/:id/members/:userId', validate(memberParam, 'params'), connect.removeMember)
router.put('/channels/:id/members/:userId/admin', validate(memberParam, 'params'), validate(memberAdminSchema), connect.setMemberAdmin)
router.patch('/channels/:id/me', id, validate(membershipSchema), connect.updateMembership)
router.post('/channels/:id/read', id, connect.markRead)
router.post('/channels/:id/typing', id, validate(typingSchema), connect.typing)
router.get('/channels/:id/messages', id, validate(messagesQuery, 'query'), connect.listMessages)
router.post('/channels/:id/messages', id, validate(messageCreateSchema), connect.postMessage)
router.get('/channels/:id/pins', id, connect.pins)
router.get('/channels/:id/files', id, connect.files)

// Messages
router.get('/messages/:id/thread', id, connect.thread)
router.patch('/messages/:id', id, validate(messageUpdateSchema), connect.editMessage)
router.delete('/messages/:id', id, connect.deleteMessage)
router.post('/messages/:id/reactions', id, validate(reactionSchema), connect.react)
router.post('/messages/:id/pin', id, validate(pinSchema), connect.pin)
router.post('/messages/:id/save', id, validate(saveSchema), connect.save)

// Lists
router.get('/saved', connect.saved)
router.get('/activity', connect.activity)
router.get('/search', validate(searchQuery, 'query'), connect.search)

// Files: the body is the file itself (application/octet-stream), its type in X-File-Type.
router.post(
  '/files',
  validate(fileQuery, 'query'),
  express.raw({ type: 'application/octet-stream', limit: MAX_FILE_BYTES + 1024 }),
  connect.uploadFile,
)
router.get('/files/:id', id, connect.downloadFile)

// Your status
router.put('/me/status', validate(statusSchema), connect.setStatus)

export default router
