import express, { Router } from 'express'
import * as hr from '../controllers/hr.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { MAX_FILE_BYTES } from '../services/hrRecords.service.js'
import { idParam } from '../validations/common.validation.js'
import {
  checklistCreateSchema,
  checklistQuery,
  completeExitSchema,
  confirmSchema,
  employeeUpdateSchema,
  exitSchema,
  fileQuery,
  letterSchema,
  settingsSchema,
  taskCreateSchema,
  taskUpdateSchema,
  userIdParam,
} from '../validations/hr.validation.js'

const router = Router()

const id = validate(idParam, 'params')
const manage = requirePermission('hr.view', 'hr.manage')

// People (HR) is for HR and admins only.
router.use(requireAuth, requirePermission('hr.view'))

router.get('/dashboard', hr.dashboard)
router.get('/settings', hr.getSettings)
router.put('/settings', manage, validate(settingsSchema), hr.updateSettings)
router.get('/letter-fields', hr.letterFields)

// Employees
router.get('/employees', hr.listEmployees)
router.get('/employees/:id', id, hr.getEmployee)
router.patch('/employees/:id', manage, id, validate(employeeUpdateSchema), hr.updateEmployee)
router.post('/employees/:id/confirm', manage, id, validate(confirmSchema), hr.confirm)
router.post('/employees/:id/exit', manage, id, validate(exitSchema), hr.startExit)
router.post('/employees/:id/exit/withdraw', manage, id, hr.withdrawExit)
router.post('/employees/:id/exit/complete', manage, id, validate(completeExitSchema), hr.completeExit)

// Files: the body is the file itself (application/octet-stream), its type in X-File-Type.
router.post(
  '/employees/:userId/files',
  manage,
  validate(userIdParam, 'params'),
  validate(fileQuery, 'query'),
  express.raw({ type: 'application/octet-stream', limit: MAX_FILE_BYTES + 1024 }),
  hr.uploadFile,
)
router.get('/files/:id', id, hr.downloadFile)
router.delete('/files/:id', manage, id, hr.removeFile)

// Letters
router.post('/employees/:userId/letters', manage, validate(userIdParam, 'params'), validate(letterSchema), hr.generateLetter)
router.delete('/letters/:id', manage, id, hr.removeLetter)

// Checklists
router.get('/checklists', validate(checklistQuery, 'query'), hr.listChecklists)
router.post('/checklists', manage, validate(checklistCreateSchema), hr.createChecklist)
router.delete('/checklists/:id', manage, id, hr.removeChecklist)
router.post('/checklists/:id/tasks', manage, id, validate(taskCreateSchema), hr.addTask)
router.patch('/tasks/:id', manage, id, validate(taskUpdateSchema), hr.updateTask)
router.delete('/tasks/:id', manage, id, hr.removeTask)

export default router
