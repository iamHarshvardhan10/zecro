// Loaded before every test file. Set first, so .env can't override them: tests never reach the real
// database, cache or mail server. test/db needs a throwaway one, given in TEST_DATABASE_URL.
Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-secret',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://test:test@127.0.0.1:1/test',
  CLIENT_URL: 'http://localhost:3000',
  REDIS_URL: '',
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  CLIENT_IP_HEADER: 'x-real-ip',
  TRUST_PROXY_HOPS: '0',
})
