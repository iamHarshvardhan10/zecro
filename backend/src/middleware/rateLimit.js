import { rateLimit } from 'express-rate-limit'

// Slows down password guessing and signup/invite spam.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many attempts, please try again in a few minutes' },
})

// PDF / Word rendering and emailing documents are heavy: limit them per member (use after requireAuth).
export const documentRenderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many downloads or emails in a short time, please wait a few minutes' },
})

export const documentSendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 50,
  keyGenerator: (req) => req.user.id,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many documents emailed in the last hour, please try again later' },
})
