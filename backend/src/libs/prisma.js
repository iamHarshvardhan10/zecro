import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

// Single shared Prisma client for the whole app.
// Opening a new TLS connection to the remote database costs ~1s, so keep
// connections alive instead of pg's default of closing them after 10s idle.
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 5 * 60 * 1000,
  keepAlive: true,
})
const prisma = new PrismaClient({ adapter })

export default prisma
