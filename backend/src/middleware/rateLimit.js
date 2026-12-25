import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import env from '../config/env.js'
import { getClientIp, isLocalAddress } from '../utils/ip.js'

const QUARTER_HOUR = 15 * 60 * 1000
const common = { standardHeaders: 'draft-8', legacyHeaders: false }

// ---------- Before sign-in: by IP address ----------
//
// The visitor's own address is only known when CLIENT_IP_HEADER or TRUST_PROXY_HOPS is set (env.js).
// Without them every visitor can look like one address (the Next.js server's), so they all share one
// counter: it gets a much higher limit, so that a few people's mistakes don't lock everyone out.
const visitorIp = (req) => {
  if (!env.CLIENT_IP_HEADER && !env.TRUST_PROXY_HOPS) return null
  const ip = getClientIp(req)
  return ip && !isLocalAddress(ip) ? ip : null
}

export const visitorKey = (req) => {
  const ip = visitorIp(req)
  return ip ? ipKeyGenerator(ip) : 'shared'
}
const perVisitor = (own, shared) => (req) => (visitorIp(req) ? own : shared)

// Signup, invitation and password-reset spam.
export const authLimiter = rateLimit({
  ...common,
  windowMs: QUARTER_HOUR,
  limit: perVisitor(20, 300),
  keyGenerator: visitorKey,
  message: { message: 'Too many attempts, please try again in a few minutes' },
})

// Links sent to clients and guests: invoices, proposals and meetings, by the link's :token or :code.
// Without the visitor's address each link is counted on its own, so a busy one can't block the rest;
// its limit is higher because everyone in a meeting then shares it.
export const publicLinkLimiter = (limit, minutes, message = 'Too many requests, please try again shortly') =>
  rateLimit({
    ...common,
    windowMs: minutes * 60 * 1000,
    limit: perVisitor(limit, limit * 5),
    keyGenerator: (req) => (visitorIp(req) ? visitorKey(req) : `link|${req.params.token ?? req.params.code}`),
    message: { message },
  })

// Password guessing. Only failed logins count. Use after validate(), which normalizes the email.
const loginMessage = { message: 'Too many failed logins, please try again in a few minutes or reset your password' }
const makeLoginLimiters = () => [
  // One account being guessed.
  rateLimit({
    ...common,
    windowMs: QUARTER_HOUR,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${visitorKey(req)}|${req.body.email}`,
    message: loginMessage,
  }),
  // One visitor trying many accounts (an office shares one address, so not too low).
  rateLimit({
    ...common,
    windowMs: QUARTER_HOUR,
    limit: perVisitor(50, 1000),
    skipSuccessfulRequests: true,
    keyGenerator: visitorKey,
    message: loginMessage,
  }),
]

export const loginLimiters = makeLoginLimiters()
export const adminLoginLimiters = makeLoginLimiters() // counted apart from members' logins

// Reset emails to one address, whether or not it has an account. Use after validate().
export const resetEmailLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.body.email,
  message: { message: 'Too many reset emails for this address, please try again in an hour' },
})

// ---------- Signed in: by member (use after requireAuth) ----------

export const passwordChangeLimiter = rateLimit({
  ...common,
  windowMs: QUARTER_HOUR,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.user.id,
  message: { message: 'Too many attempts, please try again in a few minutes' },
})

// PDF / Word rendering and emailing documents are heavy.
export const documentRenderLimiter = rateLimit({
  ...common,
  windowMs: 10 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => req.user.id,
  message: { message: 'Too many downloads or emails in a short time, please wait a few minutes' },
})

export const documentSendLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 50,
  keyGenerator: (req) => req.user.id,
  message: { message: 'Too many documents emailed in the last hour, please try again later' },
})
