import * as webpush from 'web-push'

// Prints a new VAPID key pair for browser notifications: npm run push:keys, then copy both lines
// into .env. Changing the keys later signs every browser out of notifications until its next visit.
const { publicKey, privateKey } = webpush.generateVAPIDKeys()
console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}`)
