import { Router } from 'express'
import * as notifications from '../controllers/notification.controller.js'
import { requireAuth } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { readSchema, settingsSchema, subscribeSchema, unsubscribeSchema } from '../validations/notification.validation.js'

// Every member's own notifications, settings and browsers. New ones arrive live over
// GET /connect/events and as Web Push.
const router = Router()
router.use(requireAuth)

router.get('/', notifications.list)
router.post('/read', validate(readSchema), notifications.markRead)
router.get('/settings', notifications.getSettings)
router.put('/settings', validate(settingsSchema), notifications.updateSettings)
router.post('/subscriptions', validate(subscribeSchema), notifications.subscribe)
router.delete('/subscriptions', validate(unsubscribeSchema), notifications.unsubscribe)
router.post('/test', notifications.test)

export default router
