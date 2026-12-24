import { execFileSync } from 'node:child_process'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readContent } from '../scripts/lib/content-files.ts'
import { fakeGithub } from '../functions/test/fake-github.ts'

const PROJECT_ID = 'demo-atl-lighting-design'
const TOKEN = 'fake-emulator-token'
const SECRETS = 'functions/.secret.local'
const auth = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}`
const functionsPort = process.env.ATL_EMULATOR_PORTS?.split(',')[1] ?? '5001'
const functionsUrl = `http://127.0.0.1:${functionsPort}/${PROJECT_ID}/us-central1`

const content = readContent('tests/fixtures/content')
if (content.kind !== 'read') throw new Error('fixture content has links')
const github = fakeGithub(content.files)
let server: Server
let wroteSecrets = false

async function identity(path: string, body: object, bearer?: string) {
  const response = await fetch(`${auth}/identitytoolkit.googleapis.com/v1/${path}?key=fake`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(bearer && { Authorization: `Bearer ${bearer}` }),
    },
    body: JSON.stringify(body),
  })
  return (await response.json()) as { idToken: string; localId: string }
}

async function signIn(email: string, claims: { verified: boolean; editor: boolean }) {
  const password = 'emulator-password'
  const { localId } = await identity('accounts:signUp', {
    email,
    password,
    returnSecureToken: true,
  })
  await identity(
    `projects/${PROJECT_ID}/accounts:update`,
    {
      localId,
      emailVerified: claims.verified,
      customAttributes: JSON.stringify(claims.editor ? { editor: true, editorEmail: email } : {}),
    },
    'owner',
  )
  const { idToken } = await identity('accounts:signInWithPassword', {
    email,
    password,
    returnSecureToken: true,
  })
  return idToken
}

async function call(name: string, data: unknown, idToken?: string) {
  const response = await fetch(`${functionsUrl}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken && { Authorization: `Bearer ${idToken}` }),
    },
    body: JSON.stringify({ data }),
  })
  return { status: response.status, body: await response.text() }
}

beforeAll(async () => {
  if (!existsSync(SECRETS)) {
    writeFileSync(SECRETS, `GITHUB_TOKEN=${TOKEN}\n`)
    wroteSecrets = true
  }
  server = await github.serve(Number(process.env.FAKE_GITHUB_PORT))
})

afterAll(() => {
  server.close()
  if (wroteSecrets) rmSync(SECRETS)
})

describe('editor functions in the emulator', () => {
  const grant = (email: string, ...flags: string[]) =>
    execFileSync('node', ['scripts/grant-editor.mjs', email, ...flags], {
      env: { ...process.env, PROJECT: PROJECT_ID },
      input: 'yes\n',
    }).toString()
  const linkPrinted = (email: string) =>
    execFileSync('node', ['scripts/send-sign-in-link.mjs', email], {
      env: { ...process.env, PROJECT: PROJECT_ID },
    }).toString()
  const validSince = async (localId: string) => {
    const { users } = (await identity(
      `projects/${PROJECT_ID}/accounts:lookup`,
      { localId: [localId] },
      'owner',
    )) as unknown as { users: { validSince: string }[] }
    return Number(users[0]?.validSince)
  }

  it('stop a password planted before the owner signed in from working once they are granted, print a fallback sign-in link, and sign a removed editor out', async () => {
    const email = 'planted@example.com'
    await signIn(email, { verified: true, editor: false })
    const { localId } = await identity('accounts:signInWithPassword', {
      email,
      password: 'emulator-password',
      returnSecureToken: true,
    })
    grant(email)
    const planted = await identity('accounts:signInWithPassword', {
      email,
      password: 'emulator-password',
      returnSecureToken: true,
    })
    expect(planted.idToken).toBeUndefined()
    expect(linkPrinted(email)).toMatch(/oobCode=.*mode=signIn|mode=signIn.*oobCode=/)

    const granted = await validSince(localId)
    await new Promise((done) => setTimeout(done, 1100))
    grant(email, '--remove')
    expect(await validSince(localId)).toBeGreaterThan(granted)
  })

  it('create a new editor only when asked to, and only after the owner confirms the address', () => {
    expect(() => grant('typo@example.com')).toThrow()
    expect(() => linkPrinted('typo@example.com')).toThrow()
    expect(grant('new-editor@example.com', '--create')).toContain('new-editor@example.com')
    expect(linkPrinted('new-editor@example.com')).toMatch(/oobCode=/)
  })

  it('void editor rights when a change-email code asked for before the grant is used after it', async () => {
    const email = 'victim@example.com'
    const attacker = 'attacker@example.com'
    const idToken = await signIn(email, { verified: true, editor: false })
    const { localId: victim } = await identity('accounts:signInWithPassword', {
      email,
      password: 'emulator-password',
      returnSecureToken: true,
    })
    await identity('accounts:sendOobCode', {
      requestType: 'VERIFY_AND_CHANGE_EMAIL',
      idToken,
      newEmail: attacker,
    })
    grant(email)
    const oob = async (to: string, type: string) => {
      const { oobCodes } = (await (
        await fetch(`${auth}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)
      ).json()) as { oobCodes: { email: string; requestType: string; oobCode: string }[] }
      return oobCodes.filter((code) => code.email === to && code.requestType === type).at(-1)
        ?.oobCode
    }
    await identity('accounts:update', { oobCode: await oob(email, 'VERIFY_AND_CHANGE_EMAIL') })
    await identity('accounts:sendOobCode', { requestType: 'EMAIL_SIGNIN', email: attacker })
    const taken = await identity('accounts:signInWithEmailLink', {
      email: attacker,
      oobCode: await oob(attacker, 'EMAIL_SIGNIN'),
      returnSecureToken: true,
    })
    expect(taken.localId).toBe(victim)
    expect([401, 403]).toContain((await call('loadContent', null, taken.idToken)).status)
  })

  it('refuse anyone who is not a verified editor', async () => {
    const callers = {
      'signed out': undefined,
      'a bad token': 'not-a-token',
      'an unverified editor': await signIn('unverified@example.com', {
        verified: false,
        editor: true,
      }),
      'a verified non-editor': await signIn('reader@example.com', {
        verified: true,
        editor: false,
      }),
    }
    for (const [who, idToken] of Object.entries(callers)) {
      for (const name of ['loadContent', 'listVersions', 'publish', 'publishStatus']) {
        const { status } = await call(name, null, idToken)
        expect([401, 403], `${who} calling ${name}`).toContain(status)
      }
    }
    expect(github.commits).toHaveLength(0)
  })

  it('let an editor load content and publish it as one commit, retrying after a GitHub failure, without exposing the token', async () => {
    const idToken = await signIn('editor@example.com', { verified: true, editor: true })
    const loaded = JSON.parse((await call('loadContent', null, idToken)).body) as {
      result: { files: Record<string, { version: string; text: string }> }
    }
    const path = 'pages/site.json'
    const site = loaded.result.files[path]
    const text = site.text.replace(/\s+$/, '') + '\n\n'

    const draft = { changes: [{ path, version: site.version, text }] }
    github.failNextCommit()
    const failed = await call('publish', draft, idToken)
    expect(failed.status).toBe(503)
    expect(failed.body).toContain('Could not reach GitHub')

    const published = await call('publish', draft, idToken)

    expect(published.body).toContain('"published"')
    expect(published.body).not.toContain(TOKEN)
    expect(github.commits).toEqual([
      expect.objectContaining({ write: { [path]: text }, remove: [] }),
    ])
  })
})
