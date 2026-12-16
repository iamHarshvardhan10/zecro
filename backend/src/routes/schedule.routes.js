import { Router } from 'express'
import * as schedule from '../controllers/schedule.controller.js'
import { requireAuth } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { completeSchema, deleteQuery, eventSchema, rangeQuery, upcomingQuery } from '../validations/schedule.validation.js'

const router = Router()

// Every member, whatever their role, keeps their own private schedule.
router.use(requireAuth)

router.get('/', validate(rangeQuery, 'query'), schedule.list)
router.get('/upcoming', validate(upcomingQuery, 'query'), schedule.upcoming)
router.post('/', validate(eventSchema), schedule.create)

router.get('/:id', validate(idParam, 'params'), schedule.get)
router.put('/:id', validate(idParam, 'params'), validate(eventSchema), schedule.update)
router.post('/:id/complete', validate(idParam, 'params'), validate(completeSchema), schedule.complete)
router.delete('/:id', validate(idParam, 'params'), validate(deleteQuery, 'query'), schedule.remove)

export default router
