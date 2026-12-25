import { ZodError } from 'zod'
import { recordError } from '../services/systemError.service.js'

// Express 5 forwards rejected promises from async handlers here automatically.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: err.issues[0]?.message || 'Invalid request',
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    })
  }

  // Prisma unique constraint violation
  if (err?.code === 'P2002') {
    return res.status(409).json({ message: 'A record with these details already exists' })
  }

  // Malformed JSON body
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON body' })
  }

  const status = err.status || err.statusCode || 500
  if (status >= 500) {
    console.error(err)
    // The route's pattern ("/api/invoices/:id"), not the address: that can hold ids and private tokens.
    recordError('server', `${req.method} ${req.route ? req.baseUrl + req.route.path : '(no route)'}`, err)
  }
  res.status(status).json({
    message: status >= 500 ? 'Internal server error' : err.message,
    ...(err.details && status < 500 ? { details: err.details } : {}),
  })
}

export default errorHandler
