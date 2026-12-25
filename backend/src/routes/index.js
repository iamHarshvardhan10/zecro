import { Router } from 'express'
import { redisStatus } from '../libs/redis.js'
import adminRoutes from './admin.routes.js'
import authRoutes from './auth.routes.js'
import planRoutes from './plan.routes.js'
import organizationRoutes from './organization.routes.js'
import invitationRoutes from './invitation.routes.js'
import memberRoutes from './member.routes.js'
import roleRoutes from './role.routes.js'
import discussionRoutes from './discussion.routes.js'
import teamRoutes from './team.routes.js'
import taskRoutes from './task.routes.js'
import leaveRoutes from './leave.routes.js'
import scheduleRoutes from './schedule.routes.js'
import projectRoutes from './project.routes.js'
import attendanceRoutes from './attendance.routes.js'
import documentRoutes from './document.routes.js'
import payrollRoutes from './payroll.routes.js'
import inventoryRoutes from './inventory.routes.js'
import hrRoutes from './hr.routes.js'
import crmRoutes from './crm.routes.js'
import { proposalRoutes, publicProposalRoutes } from './proposal.routes.js'
import { invoiceRoutes, publicInvoiceRoutes } from './invoice.routes.js'
import overviewRoutes from './overview.routes.js'
import searchRoutes from './search.routes.js'
import financeRoutes from './finance.routes.js'
import reportsRoutes from './reports.routes.js'
import connectRoutes from './connect.routes.js'
import notificationRoutes from './notification.routes.js'
import { meetingRoutes, publicMeetRoutes } from './meet.routes.js'

const router = Router()

router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), cache: redisStatus() })
})

router.use('/auth', authRoutes)
router.use('/admin', adminRoutes) // Zecroo's own staff, not members
router.use('/overview', overviewRoutes)
router.use('/search', searchRoutes)
router.use('/finance', financeRoutes)
router.use('/reports', reportsRoutes)
router.use('/connect', connectRoutes)
router.use('/notifications', notificationRoutes)
router.use('/meetings', meetingRoutes)
router.use('/public/meet', publicMeetRoutes)
router.use('/plans', planRoutes)
router.use('/organization', organizationRoutes)
router.use('/invitations', invitationRoutes)
router.use('/members', memberRoutes)
router.use('/roles', roleRoutes)
router.use('/discussions', discussionRoutes)
router.use('/team', teamRoutes)
router.use('/tasks', taskRoutes)
router.use('/leaves', leaveRoutes)
router.use('/schedule', scheduleRoutes)
router.use('/projects', projectRoutes)
router.use('/attendance', attendanceRoutes)
router.use('/documents', documentRoutes)
router.use('/payroll', payrollRoutes)
router.use('/inventory', inventoryRoutes)
router.use('/hr', hrRoutes)
router.use('/crm', crmRoutes)
router.use('/proposals', proposalRoutes)
router.use('/public/proposals', publicProposalRoutes)
router.use('/invoices', invoiceRoutes)
router.use('/public/invoices', publicInvoiceRoutes)

export default router
