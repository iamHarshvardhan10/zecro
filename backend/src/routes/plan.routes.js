import { Router } from 'express'
import { getPlans } from '../controllers/plan.controller.js'

const router = Router()

router.get('/', getPlans) // public: shown on the signup page

export default router
