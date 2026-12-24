import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const [email] = process.argv.slice(2)
if (!email) {
  console.error('Usage: npm run send-sign-in-link -- <email>')
  process.exit(1)
}

const rc = JSON.parse(readFileSync('.firebaserc', 'utf8'))
const projectId = process.env.PROJECT ?? rc.projects.default
const url = process.env.EDITOR_URL ?? `https://${projectId}.web.app/admin`
console.log(`Project: ${projectId}`)
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')

const auth = getAuth(initializeApp({ projectId }))
const user = await auth.getUserByEmail(email)
if (user.customClaims?.editor !== true) {
  console.error(`${email} is not an editor: run npm run grant-editor first.`)
  process.exit(1)
}
const link = await auth.generateSignInWithEmailLink(email, { url, handleCodeInApp: true })
console.log(`Sign-in link for ${email} (works once; send it privately):\n${link}`)
