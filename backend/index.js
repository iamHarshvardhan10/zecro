import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import env from './src/config/env.js'
import prisma from './src/libs/prisma.js'
import routes from './src/routes/index.js'
import notFound from './src/middleware/notFound.js'
import errorHandler from './src/middleware/errorHandler.js'
import { isMailConfigured } from './src/mail/mailer.js'
import { connectRedis, disconnectRedis } from './src/libs/redis.js'
import { startEventReminderJob } from './src/jobs/eventReminders.js'
import { startInventoryAlertJob } from './src/jobs/inventoryAlerts.js'
import { startProposalJob } from './src/jobs/proposals.js'
import { startInvoiceJob } from './src/jobs/invoices.js'
import { startNotificationJob } from './src/jobs/notifications.js'
import { isPushConfigured } from './src/libs/push.js'
import { closeRenderer } from './src/services/documentRender.service.js'
import { closeStreams } from './src/services/connectRealtime.js'
import { closeAllMeetStreams } from './src/services/meetRealtime.js'

const app = express()

// Requests come through the Next.js dev server / a reverse proxy on the same machine;
// trust only loopback proxies so req.ip (used by rate limiting) can't be spoofed.
app.set('trust proxy', 'loopback')
app.disable('x-powered-by')

// ---------- Middleware ----------
app.use(
  cors({
    origin: env.CLIENT_URL, // the Next.js frontend
    credentials: true, // allow cookies (auth) to be sent cross-origin
  })
)
// Documents carry their images inline (data: URLs), so their bodies may be larger.
app.use('/api/documents', express.json({ limit: '16mb' }))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser())

// ---------- Routes ----------
app.use('/api', routes)

// ---------- 404 + errors ----------
app.use(notFound)
app.use(errorHandler)

// ---------- Start ----------
// Fail fast if the database is unreachable instead of erroring on the first request.
try {
  await prisma.$queryRaw`SELECT 1`
  console.log('Database connected')
} catch (err) {
  console.error('Database connection failed:', err.message)
  process.exit(1)
}

// The cache is optional: without it every read goes to the database.
if (!env.REDIS_URL) {
  console.warn('REDIS_URL not set: running without the Redis cache.')
} else if (await connectRedis()) {
  console.log('Redis connected')
} else {
  console.warn('Redis unreachable: serving from the database and retrying in the background.')
}

if (env.isProduction && !env.CLIENT_IP_HEADER && !env.TRUST_PROXY_HOPS) {
  console.warn(
    'Neither CLIENT_IP_HEADER nor TRUST_PROXY_HOPS is set, so visitors’ real IP addresses cannot be seen: ' +
      'office-network check-ins are turned off, and all visitors share one login / signup limit.',
  )
}

if (!isMailConfigured) {
  console.warn('SMTP not configured: invitation links will be printed here instead of emailed.')
}

if (!isPushConfigured) {
  console.warn('Browser notifications: VAPID keys not set, so nothing pops up when Zecroo is closed. Run: npm run push:keys')
}

const server = app.listen(env.PORT, () => {
  console.log(`Server running on http://localhost:${env.PORT}`)
})

// Schedule reminder emails, checked every minute; inventory expiry alerts and proposal expiry /
// reminders, recurring invoices and overdue invoice reminders, hourly.
const stopReminders = env.ENABLE_JOBS ? startEventReminderJob() : () => {}
const stopInventoryAlerts = env.ENABLE_JOBS ? startInventoryAlertJob() : () => {}
const stopProposals = env.ENABLE_JOBS ? startProposalJob() : () => {}
const stopInvoices = env.ENABLE_JOBS ? startInvoiceJob() : () => {}
// Meeting, schedule and follow-up notifications every minute, and the morning summary.
const stopNotifications = env.ENABLE_JOBS ? startNotificationJob() : () => {}
if (env.ENABLE_JOBS) console.log('Schedule reminder and inventory alert jobs started')

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down...`)
  stopReminders()
  stopInventoryAlerts()
  stopProposals()
  stopInvoices()
  stopNotifications()
  closeStreams() // open Connect / Meet streams would keep server.close() waiting
  closeAllMeetStreams()
  server.close(async () => {
    await Promise.all([prisma.$disconnect(), disconnectRedis(), closeRenderer()])
    process.exit(0)
  })
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
