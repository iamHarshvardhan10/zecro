import { Router } from 'express'
import * as discussions from '../controllers/discussion.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { dateParam, exportQuery, pointSchema, scribeSchema } from '../validations/discussion.validation.js'

const router = Router()

// Everyone needs discussions.view. Writing points and sending the summary is also allowed
// for the day's note-taker without discussions.manage; the service enforces that.
router.use(requireAuth, requirePermission('discussions.view'))

router.get('/assignees', requirePermission('discussions.manage'), discussions.listAssignees)
// Members a point can be assigned to; the note-taker needs this without discussions.manage.
router.get('/members', discussions.listMembers)
router.get('/export', validate(exportQuery, 'query'), discussions.exportExcel)

router.patch('/points/:id', validate(idParam, 'params'), validate(pointSchema), discussions.updatePoint)
router.delete('/points/:id', validate(idParam, 'params'), discussions.deletePoint)

router.get('/:date', validate(dateParam, 'params'), discussions.getDay)
router.put('/:date/scribe', requirePermission('discussions.manage'), validate(dateParam, 'params'), validate(scribeSchema), discussions.setScribe)
router.post('/:date/points', validate(dateParam, 'params'), validate(pointSchema), discussions.addPoint)
router.post('/:date/send', validate(dateParam, 'params'), discussions.sendSummary)

export default router
