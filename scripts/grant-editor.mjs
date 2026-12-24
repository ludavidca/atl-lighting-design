import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const [email, flag] = process.argv.slice(2)
if (!email || (flag && flag !== '--remove')) {
  console.error('Usage: npm run grant-editor -- <email> [--remove]')
  process.exit(1)
}

const rc = JSON.parse(readFileSync('.firebaserc', 'utf8'))
const projectId = process.env.PROJECT ?? rc.projects.default
console.log(`Project: ${projectId}`)
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')

const auth = getAuth(initializeApp({ projectId }))
const unknown = (error) => {
  if (error?.code !== 'auth/user-not-found' || flag === '--remove') throw error
  console.log(`${email}: no account yet, creating one.`)
  return auth.createUser({ email })
}
const user = await auth.getUserByEmail(email).catch(unknown)
const claims = { ...user.customClaims }
if (flag === '--remove') delete claims.editor
else claims.editor = true
if (flag !== '--remove')
  await auth.updateUser(user.uid, { password: randomBytes(32).toString('base64url') })
await auth.setCustomUserClaims(user.uid, claims)
await auth.revokeRefreshTokens(user.uid)
console.log(
  flag === '--remove'
    ? `${email}: editor removed and signed out everywhere. Publishing and uploads stop within the hour.`
    : `${email}: editor granted and signed out everywhere. They sign in to /admin again with a new link.`,
)
