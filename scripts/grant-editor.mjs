import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline/promises'

const [given, flag] = process.argv.slice(2)
if (!given || (flag && flag !== '--remove' && flag !== '--create')) {
  console.error('Usage: npm run grant-editor -- <email> [--create | --remove]')
  process.exit(1)
}
const email = given.trim().toLowerCase()

const rc = JSON.parse(readFileSync('.firebaserc', 'utf8'))
const projectId = process.env.PROJECT ?? rc.projects.default
console.log(`Project: ${projectId}`)
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')

const auth = getAuth(initializeApp({ projectId }))

async function confirmed(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await prompt.question(question)
  prompt.close()
  return answer.trim().toLowerCase() === 'yes'
}

async function account() {
  try {
    return await auth.getUserByEmail(email)
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') throw error
  }
  if (flag !== '--create') {
    console.error(`${email} has no account. Check the spelling, or add --create to make one.`)
    process.exit(1)
  }
  if (!(await confirmed(`Create an editor account for exactly "${email}"? Type yes: `))) {
    console.error('Nothing changed.')
    process.exit(1)
  }
  return auth.createUser({ email })
}

const user = await account()
const claims = { ...user.customClaims }
delete claims.editor
delete claims.editorEmail
if (flag !== '--remove') {
  const others = user.providerData
    .map((provider) => provider.providerId)
    .filter((id) => id !== 'password')
  await auth.updateUser(user.uid, {
    password: randomBytes(32).toString('base64url'),
    ...(others.length && { providersToUnlink: others }),
  })
  Object.assign(claims, { editor: true, editorEmail: email })
}
await auth.setCustomUserClaims(user.uid, claims)
await auth.revokeRefreshTokens(user.uid)
console.log(
  flag === '--remove'
    ? `${email}: editor removed and signed out everywhere. Publishing and uploads stop within the hour.`
    : `${email}: editor granted and signed out everywhere. They sign in to /admin again with a new link.`,
)
