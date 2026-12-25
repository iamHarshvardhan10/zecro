import 'dotenv/config'

const required = (key) => {
  const value = process.env[key]
  if (!value) throw new Error(`Missing required environment variable: ${key}`)
  return value
}

const isProduction = process.env.NODE_ENV === 'production'

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProduction,
  PORT: Number(process.env.PORT) || 5000,
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  APP_NAME: process.env.APP_NAME || 'Zecroo',

  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_NAME: process.env.COOKIE_NAME || 'zecroo_token',

  INVITE_EXPIRY_DAYS: Number(process.env.INVITE_EXPIRY_DAYS) || 7,
  PAID_PLAN_TRIAL_DAYS: Number(process.env.PAID_PLAN_TRIAL_DAYS) || 14,

  // Optional cache. Leave empty to run without Redis (every read goes to Postgres).
  REDIS_URL: process.env.REDIS_URL,
  CACHE_PREFIX: process.env.CACHE_PREFIX || 'zecroo:',

  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === 'true', // true for port 465
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  MAIL_FROM: process.env.MAIL_FROM || 'Zecroo <no-reply@zecroo.app>',
  // Page colour around the emails: "ink" (dark, default) or "lavender" (soft purple).
  EMAIL_THEME: process.env.EMAIL_THEME || 'ink',

  // How to find a member's real IP address, for the attendance office-network check.
  // The Next.js /api rewrite passes X-Forwarded-For through unchanged and adds nothing, so only
  // entries written by your own reverse proxy / load balancer can be trusted:
  //   CLIENT_IP_HEADER  a header your edge sets and overwrites itself, e.g. "cf-connecting-ip"
  //                     (Cloudflare) or "x-real-ip" (nginx: proxy_set_header X-Real-IP $remote_addr).
  //   TRUST_PROXY_HOPS  else: how many proxies in front of the app append to X-Forwarded-For
  //                     (1 for a single nginx / load balancer). 0 (default) ignores the header.
  CLIENT_IP_HEADER: process.env.CLIENT_IP_HEADER?.trim().toLowerCase() || null,
  TRUST_PROXY_HOPS: Math.max(0, Number(process.env.TRUST_PROXY_HOPS) || 0),

  // Zecroo Meet. Recordings are saved as files here (kept out of the database; back this folder up).
  MEETING_STORAGE_DIR: process.env.MEETING_STORAGE_DIR || 'storage/meetings',
  // STUN / TURN servers for the browsers, as JSON (RTCIceServer[]). The default STUN server works on
  // most networks; add a TURN relay for strict corporate / mobile networks, e.g.
  // [{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:turn.example.com:3478","username":"u","credential":"p"}]
  MEET_ICE_SERVERS: (() => {
    try {
      return process.env.MEET_ICE_SERVERS ? JSON.parse(process.env.MEET_ICE_SERVERS) : null
    } catch {
      console.warn('MEET_ICE_SERVERS is not valid JSON; using the default STUN server.')
      return null
    }
  })() ?? [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],

  // Browser notifications (Web Push). Create the pair once with: npm run push:keys
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || null,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || null,
  // Who the push services can contact about this server: "mailto:you@company.com" or an https:// address.
  VAPID_SUBJECT:
    process.env.VAPID_SUBJECT ||
    (process.env.CLIENT_URL?.startsWith('https://') ? process.env.CLIENT_URL : 'mailto:admin@example.com'),

  // Background jobs (schedule reminder emails). Set to "false" on servers that should only serve
  // requests; running it on several servers is safe, each reminder is still sent once.
  ENABLE_JOBS: process.env.ENABLE_JOBS !== 'false',
}

export default env
