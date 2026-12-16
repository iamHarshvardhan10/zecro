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
  APP_NAME: process.env.APP_NAME || 'Zecro',

  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_NAME: process.env.COOKIE_NAME || 'zecro_token',

  INVITE_EXPIRY_DAYS: Number(process.env.INVITE_EXPIRY_DAYS) || 7,
  PAID_PLAN_TRIAL_DAYS: Number(process.env.PAID_PLAN_TRIAL_DAYS) || 14,

  // Optional cache. Leave empty to run without Redis (every read goes to Postgres).
  REDIS_URL: process.env.REDIS_URL,
  CACHE_PREFIX: process.env.CACHE_PREFIX || 'zecro:',

  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === 'true', // true for port 465
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  MAIL_FROM: process.env.MAIL_FROM || 'Zecro <no-reply@zecro.app>',
  // Page colour around the emails: "ink" (dark, default) or "lavender" (soft purple).
  EMAIL_THEME: process.env.EMAIL_THEME || 'ink',

  // Background jobs (schedule reminder emails). Set to "false" on servers that should only serve
  // requests; running it on several servers is safe, each reminder is still sent once.
  ENABLE_JOBS: process.env.ENABLE_JOBS !== 'false',
}

export default env
