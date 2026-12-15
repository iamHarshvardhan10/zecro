import { Router } from 'express'
import * as tasks from '../controllers/task.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import { createTaskSchema, dayQuery, updateTaskSchema } from '../validations/task.validation.js'

const router = Router()

// Everyone needs tasks.view. Assigning to others and editing others' tasks needs tasks.manage;
// the assignee can always work on their own tasks. The service enforces that.
router.use(requireAuth, requirePermission('tasks.view'))

router.get('/', validate(dayQuery, 'query'), tasks.getDay)
router.get('/members', tasks.listMembers)
router.post('/', validate(createTaskSchema), tasks.createTask)
router.patch('/:id', validate(idParam, 'params'), validate(updateTaskSchema), tasks.updateTask)
router.delete('/:id', validate(idParam, 'params'), tasks.deleteTask)

export default router
