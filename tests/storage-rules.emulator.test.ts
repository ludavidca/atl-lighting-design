import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, describe, it } from 'vitest'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-atl-lighting-design',
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
  await env.withSecurityRulesDisabled(async (context) => {
    await context
      .storage()
      .ref('derived/p1/480.webp')
      .put(new Uint8Array([1]))
  })
})

afterAll(() => env.cleanup())

type Storage = ReturnType<ReturnType<RulesTestEnvironment['unauthenticatedContext']>['storage']>

const upload = async (storage: Storage, path: string, contentType = 'image/jpeg', bytes = 1) => {
  await storage.ref(path).put(new Uint8Array(bytes), { contentType })
}
const editor = {
  email: 'editor@example.com',
  email_verified: true,
  editor: true,
  editorEmail: 'editor@example.com',
}

const people = {
  'signed out': () => env.unauthenticatedContext(),
  'signed in but not an editor': () =>
    env.authenticatedContext('u2', { email: 'other@example.com', email_verified: true }),
  'an editor with an unverified email': () =>
    env.authenticatedContext('u3', { ...editor, email_verified: false }),
  'an editor whose email changed after the grant': () =>
    env.authenticatedContext('u4', { ...editor, email: 'attacker@example.com' }),
}

describe('photo storage', () => {
  it.each(Object.entries(people))('%s cannot upload or read photos', async (_, who) => {
    const storage = who().storage()
    await assertFails(upload(storage, 'originals/p2'))
    await assertFails(storage.ref('derived/p1/480.webp').getDownloadURL())
  })

  it('an editor uploads accepted photos and reads sizes, and nothing else', async () => {
    const storage = env.authenticatedContext('u1', editor).storage()
    await assertSucceeds(upload(storage, 'originals/p2'))
    await assertFails(upload(storage, 'originals/p2'))
    await assertSucceeds(storage.ref('derived/p1/480.webp').getDownloadURL())

    await assertFails(upload(storage, 'originals/p3', 'text/plain'))
    await assertFails(upload(storage, 'originals/p3', 'image/heic'))
    await assertFails(upload(storage, 'originals/p3', 'image/jpeg', 30 * 1024 * 1024 + 1))
    await assertFails(upload(storage, 'derived/p1/480.webp'))
    await assertFails(storage.ref('originals/p2').delete())
    await assertFails(storage.ref('originals/p2').getDownloadURL())
  })
})
