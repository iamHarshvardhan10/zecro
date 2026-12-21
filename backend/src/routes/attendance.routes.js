import { Router } from 'express'
import * as attendance from '../controllers/attendance.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { dateQuery, monthQuery, networkSchema, settingsSchema } from '../validations/attendance.validation.js'

const router = Router()

// Every member checks in / out (only from an office network) and sees their own attendance.
// attendance.view sees everyone's day; attendance.manage edits office networks and the time zone.
router.use(requireAuth)

router.get('/me', validate(monthQuery, 'query'), attendance.getMine)
router.post('/check-in', attendance.checkIn)
router.post('/check-out', attendance.checkOut)

router.get('/team', requirePermission('attendance.view'), validate(dateQuery, 'query'), attendance.teamDay)

router.get('/networks', requirePermission('attendance.manage'), attendance.getNetworks)
router.post('/networks', requirePermission('attendance.manage'), validate(networkSchema), attendance.addNetwork)
router.delete('/networks/:id', requirePermission('attendance.manage'), validate(idParam, 'params'), attendance.removeNetwork)
router.put('/settings', requirePermission('attendance.manage'), validate(settingsSchema), attendance.updateSettings)

export default router
