import { Router } from 'express'
import * as crm from '../controllers/crm.controller.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import validate from '../middleware/validate.js'
import { idParam } from '../validations/common.validation.js'
import {
  activityCreateSchema,
  activityQuery,
  activityUpdateSchema,
  clientCreateSchema,
  clientUpdateSchema,
  contactSchema,
  contactUpdateSchema,
  dealCreateSchema,
  dealListQuery,
  dealUpdateSchema,
} from '../validations/crm.validation.js'

const router = Router()

const id = validate(idParam, 'params')
const manage = requirePermission('crm.view', 'crm.manage')

// crm.view sees the CRM (only their own clients and deals without crm.all, see crm.service.js).
router.use(requireAuth, requirePermission('crm.view'))

router.get('/overview', crm.overview)
router.get('/members', crm.members)

router.get('/clients', crm.listClients)
router.post('/clients', manage, validate(clientCreateSchema), crm.createClient)
router.get('/clients/:id', id, crm.getClient)
router.patch('/clients/:id', manage, id, validate(clientUpdateSchema), crm.updateClient)
router.delete('/clients/:id', manage, id, crm.removeClient)
router.post('/clients/:id/contacts', manage, id, validate(contactSchema), crm.addContact)
router.patch('/contacts/:id', manage, id, validate(contactUpdateSchema), crm.updateContact)
router.delete('/contacts/:id', manage, id, crm.removeContact)

router.get('/deals', validate(dealListQuery, 'query'), crm.listDeals)
router.post('/deals', manage, validate(dealCreateSchema), crm.createDeal)
router.get('/deals/:id', id, crm.getDeal)
router.patch('/deals/:id', manage, id, validate(dealUpdateSchema), crm.updateDeal)
router.delete('/deals/:id', manage, id, crm.removeDeal)

router.get('/activities', validate(activityQuery, 'query'), crm.listActivities)
router.post('/activities', manage, validate(activityCreateSchema), crm.createActivity)
router.patch('/activities/:id', manage, id, validate(activityUpdateSchema), crm.updateActivity)
router.delete('/activities/:id', manage, id, crm.removeActivity)

export default router
