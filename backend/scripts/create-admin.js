// Makes a platform admin account (the /admin panel), or resets one: run it again with the same email
// for a new password and authenticator key. That also signs the account out everywhere.
//
//   npm run admin:create

import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import prisma from '../src/libs/prisma.js'
import { saveAdmin } from '../src/services/admin.service.js'
import { encryptSecret, generateSecret, matchingStep, setupUri } from '../src/utils/totp.js'
import { emailField, nameField, passwordField } from '../src/validations/common.validation.js'

let hidden = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk)
    done()
  },
})
const rl = createInterface({ input: process.stdin, output, terminal: true })
rl.on('SIGINT', () => process.exit(1))

const ask = (question, { secret = false } = {}) =>
  new Promise((resolve) => {
    process.stdout.write(question)
    hidden = secret
    rl.question('', (answer) => {
      hidden = false
      if (secret) process.stdout.write('\n')
      resolve(answer)
    })
  })

const askValid = async (question, schema, options) => {
  for (;;) {
    const result = schema.safeParse(await ask(question, options))
    if (result.success) return result.data
    console.log(`  ${result.error.issues[0].message}`)
  }
}

const email = await askValid('Email: ', emailField)
const name = await askValid('Name: ', nameField)
let password
for (;;) {
  password = await askValid('Password (hidden, 12 characters or more): ', passwordField.min(12, 'Use at least 12 characters'), { secret: true })
  if ((await ask('Password again: ', { secret: true })) === password) break
  console.log('  The passwords don’t match')
}

const secret = generateSecret()
console.log(`
Add this to your authenticator app (Google Authenticator, Authy, 1Password…): choose "Enter a setup key".
  Account: ${email}
  Key:     ${secret.match(/.{4}/g).join(' ')}
  Type:    time based
Or as a link: ${setupUri(secret, email)}
Keep the key private. It isn’t shown again.
`)
let step = null
while (step === null) {
  step = matchingStep(secret, (await ask('Code the app shows now: ')).replace(/\s/g, ''))
  if (step === null) console.log('  That code doesn’t match. Check the key and your phone’s clock.')
}

await saveAdmin({ email, name, password, encryptedSecret: encryptSecret(secret), totpLastStep: step })
console.log(`\nDone. Sign in at /admin with the next code your app shows.`)
rl.close()
await prisma.$disconnect()
process.exit(0)
