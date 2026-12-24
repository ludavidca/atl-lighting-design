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
      customAttributes: JSON.stringify(claims.editor ? { editor: true } : {}),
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
  it('stop a password planted before the owner signed in from working once they are granted, and create a new editor and print a fallback sign-in link', async () => {
    const email = 'planted@example.com'
    await signIn(email, { verified: true, editor: false })
    execFileSync('node', ['scripts/grant-editor.mjs', email], {
      env: { ...process.env, PROJECT: PROJECT_ID },
    })
    const planted = await identity('accounts:signInWithPassword', {
      email,
      password: 'emulator-password',
      returnSecureToken: true,
    })
    expect(planted.idToken).toBeUndefined()
    const printed = execFileSync('node', ['scripts/send-sign-in-link.mjs', email], {
      env: { ...process.env, PROJECT: PROJECT_ID },
    }).toString()
    expect(printed).toMatch(/oobCode=.*mode=signIn|mode=signIn.*oobCode=/)

    execFileSync('node', ['scripts/grant-editor.mjs', 'new-editor@example.com'], {
      env: { ...process.env, PROJECT: PROJECT_ID },
    })
    const fresh = execFileSync(
      'node',
      ['scripts/send-sign-in-link.mjs', 'new-editor@example.com'],
      {
        env: { ...process.env, PROJECT: PROJECT_ID },
      },
    ).toString()
    expect(fresh).toMatch(/oobCode=/)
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
