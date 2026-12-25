import { Router } from 'express'
import * as leaves from '../controllers/leave.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import ApiError from '../utils/ApiError.js'
import { idParam } from '../validations/common.validation.js'
import {
  allowanceSchema,
  applySchema,
  holidaySchema,
  holidaysSchema,
  requestsQuery,
  reviewSchema,
  userIdParam,
  yearQuery,
} from '../validations/leave.validation.js'

const router = Router()

// Every member can see and ask for their own leave. leaves.approve (HR, Managers, Owner) gets the
// request emails and approves or rejects; hr.view sees everyone's leave; hr.manage sets allowances
// and keeps the holiday list, which every member can see.
router.use(requireAuth)

// Either permission is enough to see everyone's leave.
const canSeeAll = (req, res, next) => {
  if (req.permissions.has('hr.view') || req.permissions.has('leaves.approve')) return next()
  throw new ApiError(403, 'You do not have permission to do this')
}

router.get('/me', validate(yearQuery, 'query'), leaves.getMine)
router.post('/', validate(applySchema), leaves.apply)

router.get('/requests', canSeeAll, validate(requestsQuery, 'query'), leaves.listRequests)
router.get('/allowances', canSeeAll, validate(yearQuery, 'query'), leaves.listAllowances)
router.put(
  '/allowances/:userId',
  requirePermission('hr.manage'),
  validate(userIdParam, 'params'),
  validate(allowanceSchema),
  leaves.setAllowance,
)

router.get('/holidays', validate(yearQuery, 'query'), leaves.listHolidays)
router.post('/holidays', requirePermission('hr.manage'), validate(holidaysSchema), leaves.addHolidays)
router.patch('/holidays/:id', requirePermission('hr.manage'), validate(idParam, 'params'), validate(holidaySchema), leaves.updateHoliday)
router.delete('/holidays/:id', requirePermission('hr.manage'), validate(idParam, 'params'), leaves.removeHoliday)

router.post('/:id/cancel', validate(idParam, 'params'), leaves.cancel)
router.post('/:id/review', requirePermission('leaves.approve'), validate(idParam, 'params'), validate(reviewSchema), leaves.review)

export default router
