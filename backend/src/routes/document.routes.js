import { Router } from 'express'
import * as documents from '../controllers/document.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { documentRenderLimiter, documentSendLimiter } from '../middleware/rateLimit.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  documentCreateSchema,
  documentUpdateSchema,
  listQuery,
  sendSchema,
  templateCreateSchema,
  templateUpdateSchema,
} from '../validations/document.validation.js'

const router = Router()

// documents.view opens and downloads; documents.manage designs templates and edits documents;
// documents.send emails them.
router.use(requireAuth, requirePermission('documents.view'))

const manage = requirePermission('documents.manage')
const id = validate(idParam, 'params')

// Templates
router.get('/templates', validate(listQuery, 'query'), documents.listTemplates)
router.post('/templates', manage, validate(templateCreateSchema), documents.createTemplate)
router.get('/templates/:id', id, documents.getTemplate)
router.patch('/templates/:id', manage, id, validate(templateUpdateSchema), documents.updateTemplate)
router.post('/templates/:id/duplicate', manage, id, documents.duplicateTemplate)
router.delete('/templates/:id', manage, id, documents.removeTemplate)
router.get('/templates/:id/pdf', id, documentRenderLimiter, documents.download('template', 'pdf'))
router.get('/templates/:id/docx', id, documentRenderLimiter, documents.download('template', 'docx'))

// Documents
router.get('/', validate(listQuery, 'query'), documents.listDocuments)
router.post('/', manage, validate(documentCreateSchema), documents.createDocument)
router.get('/:id', id, documents.getDocument)
router.patch('/:id', manage, id, validate(documentUpdateSchema), documents.updateDocument)
router.post('/:id/duplicate', manage, id, documents.duplicateDocument)
router.delete('/:id', manage, id, documents.removeDocument)
router.get('/:id/pdf', id, documentRenderLimiter, documents.download('document', 'pdf'))
router.get('/:id/docx', id, documentRenderLimiter, documents.download('document', 'docx'))
router.post(
  '/:id/send',
  requirePermission('documents.send'),
  id,
  documentSendLimiter,
  validate(sendSchema),
  documents.send,
)

export default router
