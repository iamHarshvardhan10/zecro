import { Router } from 'express'
import authRoutes from './auth.routes.js'
import planRoutes from './plan.routes.js'
import organizationRoutes from './organization.routes.js'
import invitationRoutes from './invitation.routes.js'
import memberRoutes from './member.routes.js'
import roleRoutes from './role.routes.js'

const router = Router()

router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() })
})

router.use('/auth', authRoutes)
router.use('/plans', planRoutes)
router.use('/organization', organizationRoutes)
router.use('/invitations', invitationRoutes)
router.use('/members', memberRoutes)
router.use('/roles', roleRoutes)

export default router
