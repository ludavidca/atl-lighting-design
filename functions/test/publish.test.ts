import { describe, expect, it, vi } from 'vitest'
import { publishRequest } from '../../shared/schema/publish.ts'
import { readContent } from '../../scripts/lib/content-files.ts'
import { rateLimit, requireEditor } from '../src/editor/access.ts'
import { github, type Job, type Repo, type Run } from '../src/editor/github.ts'
import {
  deployProgress,
  loadVersion,
  markLive,
  publish,
  type PhotoReady,
} from '../src/editor/publish.ts'
import { fakeGithub } from './fake-github.ts'

const content = readContent('tests/fixtures/content')
if (content.kind !== 'read') throw new Error('fixture content has links')
const start = content.files

const PROJECT = 'projects/fangxia-hotel.json'
const project = JSON.parse(start[PROJECT]) as Record<string, unknown>
const order = JSON.parse(start['order.json']) as Record<string, string[] | undefined>
const edited = (changes: Record<string, unknown>) =>
  JSON.stringify({ ...project, ...changes }, null, 2)

const allPhotosReady: PhotoReady = () => Promise.resolve(true)

function setup() {
  const fake = fakeGithub(start)
  const change = (path: string, text: string | null) => ({
    path,
    version: fake.files.has(path) ? fake.version(path) : null,
    text,
  })
  const run = (changes: ReturnType<typeof change>[], photoReady = allPhotosReady, base?: string) =>
    publish(fake.repo, photoReady, publishRequest.parse({ changes, base }))
  return { fake, change, run }
}

describe('publish', () => {
  it('commits several changed files, including a deletion, as one commit', async () => {
    const { fake, change, run } = setup()

    const result = await run([
      change(PROJECT, edited({ year: 2024, title: { en: 'Fangxia', cn: '放下' } })),
      change(
        'order.json',
        JSON.stringify({
          ...order,
          '2023': order['2023']?.filter((slug) => slug !== 'fangxia-hotel'),
          '2024': [...(order['2024'] ?? []), 'fangxia-hotel'],
        }),
      ),
      change('news/ies-awards-2026.json', null),
    ])

    expect(result).toMatchObject({ outcome: 'published' })
    expect(fake.commits).toHaveLength(1)
    expect(Object.keys(fake.commits[0].write).sort()).toEqual([PROJECT, 'order.json'].sort())
    expect(fake.commits[0].remove).toEqual(['news/ies-awards-2026.json'])
    expect(fake.commits[0].message).toBe(
      'ATL editor: projects/fangxia-hotel.json, order.json, news/ies-awards-2026.json',
    )
  })

  it('refuses invalid content with field errors and commits nothing', async () => {
    const { fake, change, run } = setup()

    const result = await run([change(PROJECT, edited({ title: { en: 'Fangxia', cn: '' } }))])

    expect(result).toMatchObject({
      outcome: 'invalid',
      errors: [{ file: PROJECT, field: 'title.cn' }],
    })
    expect(fake.commits).toHaveLength(0)
  })

  it('refuses a photo that has not been resized yet', async () => {
    const { fake, change, run } = setup()
    const photo = { id: 'new-photo', width: 1200, height: 800 }

    const result = await run([change(PROJECT, edited({ cover: photo }))], (folder) =>
      Promise.resolve(folder !== 'new-photo'),
    )

    expect(result).toMatchObject({
      outcome: 'invalid',
      errors: [
        { file: PROJECT, field: 'cover', message: { en: 'This photo has not been uploaded' } },
      ],
    })
    expect(fake.commits).toHaveLength(0)
  })

  it('writes nothing when a file changed elsewhere since the editor loaded it', async () => {
    const { fake, change, run } = setup()
    const stale = change(PROJECT, edited({ year: 2022 }))
    fake.editElsewhere(PROJECT, edited({ year: 2021 }))

    const result = await run([change('categories.json', '[]'), stale])

    expect(result).toEqual({ outcome: 'changed-elsewhere', files: [PROJECT] })
    expect(fake.commits).toHaveLength(0)
  })

  it('a restore is refused when any content changed since the version it was prepared from, but not when only code changed', async () => {
    const { fake, change, run } = setup()
    const { commit: prepared } = await fake.repo.read()
    const restore = [change(PROJECT, edited({ title: { en: 'Fangxia', cn: '放下' } }))]
    fake.editElsewhere('pages/site.json', start['pages/site.json'])

    expect(await run(restore, allPhotosReady, prepared)).toMatchObject({ outcome: 'published' })

    const { commit: again } = await fake.repo.read()
    fake.editElsewhere('categories.json', '[]')
    expect(await run([change(PROJECT, edited({ hidden: true }))], allPhotosReady, again)).toEqual({
      outcome: 'changed-elsewhere',
      files: ['categories.json'],
    })
    expect(fake.commits).toHaveLength(1)
  })

  it('a restore sent again after its reply was lost counts as published, and one from a version not on main is refused', async () => {
    const { fake, change, run } = setup()
    const { commit: prepared } = await fake.repo.read()
    const restore = [
      change(PROJECT, edited({ hidden: true })),
      change('news/ies-awards-2026.json', null),
    ]
    await expect(run(restore, allPhotosReady, 'f'.repeat(64))).rejects.toThrow()

    expect(await run(restore, allPhotosReady, prepared)).toMatchObject({ outcome: 'published' })
    const { commit: head } = await fake.repo.read()
    expect(await run(restore, allPhotosReady, prepared)).toEqual({
      outcome: 'unchanged',
      commit: head,
    })
    expect(fake.commits).toHaveLength(1)
  })

  it('a restore prepared while main is at a code commit is checked against that commit', async () => {
    const { fake, change, run } = setup()
    const prepared = fake.codeCommit()
    const restore = [change(PROJECT, edited({ hidden: true }))]
    fake.codeCommit()
    expect(await run(restore, allPhotosReady, prepared)).toMatchObject({ outcome: 'published' })

    const { commit: head } = await fake.repo.read()
    expect(await run(restore, allPhotosReady, prepared)).toEqual({
      outcome: 'unchanged',
      commit: head,
    })

    const again = fake.codeCommit()
    fake.editElsewhere('categories.json', '[]')
    expect(await run([change(PROJECT, edited({ year: 2020 }))], allPhotosReady, again)).toEqual({
      outcome: 'changed-elsewhere',
      files: ['categories.json'],
    })
    expect(fake.commits).toHaveLength(1)
  })

  it('publishing the same draft twice, or retrying after a GitHub failure, makes one commit', async () => {
    const { fake, change, run } = setup()
    const draft = [change(PROJECT, edited({ year: 2023, hidden: true }))]

    fake.failNextCommit()
    await expect(run(draft)).rejects.toThrow()
    expect(await run(draft)).toMatchObject({ outcome: 'published' })
    expect(await run(draft)).toMatchObject({ outcome: 'unchanged' })
    expect(fake.commits).toHaveLength(1)
  })

  it('retries when main moves between reading and committing', async () => {
    const { fake, change, run } = setup()
    const read = fake.repo.read.bind(fake.repo)
    fake.repo.read = async () => {
      const snapshot = await read()
      fake.repo.read = read
      fake.editElsewhere('pages/site.json', start['pages/site.json'])
      return snapshot
    }

    expect(await run([change(PROJECT, edited({ hidden: true }))])).toMatchObject({
      outcome: 'published',
    })
    expect(fake.commits).toHaveLength(1)
  })

  it.each([
    '../x',
    '.github/workflows/ci.yml',
    'package.json',
    'content/../x',
    'projects/../../x.json',
    'projects/a/b.json',
  ])('refuses to write %s', (path) => {
    expect(
      publishRequest.safeParse({ changes: [{ path, version: null, text: '{}' }] }).success,
    ).toBe(false)
  })
})

describe('publish request', () => {
  it('caps each file in bytes, so Chinese text cannot slip past the limit', () => {
    const change = { path: 'pages/site.json', version: null, text: '中'.repeat(100_000) }
    expect(publishRequest.safeParse({ changes: [change] }).success).toBe(false)
  })
})

describe('GitHub module', () => {
  it('keeps the token out of errors even when GitHub echoes it back', async () => {
    const token = 'github_pat_SECRET'
    const echo = vi.fn((_: unknown, init?: RequestInit) =>
      Promise.resolve(Response.json({ message: JSON.stringify(init?.headers) }, { status: 401 })),
    )
    const repo = github({ token, repository: 'owner/site', fetch: echo })

    const error = await repo.read().catch((caught: unknown) => caught)

    expect(String(error)).toMatch(/401/)
    expect(JSON.stringify(error) + String(error)).not.toContain(token)
  })
})

describe('earlier versions', () => {
  it('reads content at a past commit and lists content commits newest first', async () => {
    const fake = fakeGithub({ 'pages/site.json': 'one' })
    const server = await fake.serve(0)
    const { port } = server.address() as { port: number }
    const repo = github({
      token: 't',
      repository: 'owner/site',
      api: `http://127.0.0.1:${String(port)}`,
    })
    const first = await repo.read()
    await fake.repo.commit({
      parent: first.commit,
      message: 'Publish by a@b.c: pages/site.json',
      write: { 'pages/site.json': 'two' },
      remove: [],
    })

    const versions = await repo.history()
    expect(versions.map((version) => version.message)).toEqual([
      'Publish by a@b.c: pages/site.json',
      'Start',
    ])
    expect((await repo.read(first.commit)).files['pages/site.json'].text).toBe('one')
    expect((await repo.read()).files['pages/site.json'].text).toBe('two')
    server.close()
  })
})

describe('loading a version', () => {
  it('reads main, or a commit from the version list, and refuses any other ID', async () => {
    const fake = fakeGithub(start)
    const { commit } = await fake.repo.read()
    fake.editElsewhere('categories.json', '[]')

    expect(await loadVersion(fake.repo)).toMatchObject({
      files: { 'categories.json': { text: '[]' } },
    })
    expect(await loadVersion(fake.repo, commit)).toMatchObject({
      commit,
      files: { 'categories.json': { text: start['categories.json'] } },
    })
    expect(await loadVersion(fake.repo, fake.version('categories.json'))).toBe('unknown')
  })
})

describe('publish status', () => {
  const run = (
    commit: string,
    state: Run['state'],
    at = '2026-12-02T00:00:00Z',
    seconds?: number,
  ): Run => ({ id: commit.charCodeAt(0), commit, at, state, ...(seconds ? { seconds } : {}) })
  const steps = (names: string[], running: number) =>
    names.map((name, index) => ({
      name,
      state:
        index < running
          ? ('done' as const)
          : index === running
            ? ('running' as const)
            : ('waiting' as const),
    }))
  const CHECK = [
    'Set up job',
    'Run npm run validate',
    'Run npm run build && npm run check:output',
    'Run npm run smoke',
  ]
  const check = (running: number): Job => ({
    name: 'check',
    state: 'running',
    steps: steps(CHECK, running),
  })
  const deploy = (state: Job['state']): Job => ({ name: 'deploy', state, steps: [] })
  const online = (state: Job['state']): Job => ({
    name: 'deploy',
    state: 'failed',
    steps: [{ name: 'Run npx firebase deploy --only hosting --non-interactive', state }],
  })
  const progress = (runs: Run[], jobs: Job[] = []) =>
    deployProgress(
      { runs: () => Promise.resolve(runs), jobs: () => Promise.resolve(jobs) } as unknown as Repo,
      'a',
    )

  it.each([
    ['saved before its deploy starts', [run('b', 'passed')], [], 'saved'],
    ['checking while its deploy is queued', [run('a', 'running')], [], 'checking'],
    ['checking while the content is checked', [run('a', 'running')], [check(1)], 'checking'],
    [
      'building while the pages are built',
      [run('a', 'running')],
      [check(2), deploy('waiting')],
      'building',
    ],
    ['building while the built pages are tried out', [run('a', 'running')], [check(3)], 'building'],
    [
      'going live once the site is being put online',
      [run('a', 'running')],
      [{ ...check(4), state: 'done' }, deploy('running')],
      'going-live',
    ],
    ['live once its deploy passes', [run('a', 'passed')], [], 'live'],
    [
      'live when its deploy failed after putting the site online',
      [run('a', 'failed')],
      [online('done'), { name: 'deploy', state: 'failed', steps: [] }],
      'live',
    ],
    [
      'failed when its deploy failed before the site went online',
      [run('a', 'failed')],
      [online('failed')],
      'failed',
    ],
    ['live when a newer deploy passes', [run('c', 'passed'), run('a', 'failed')], [], 'live'],
    ['failed when its deploy fails', [run('c', 'failed'), run('a', 'failed')], [], 'failed'],
  ] as const)('is %s', async (_, runs, jobs, status) => {
    expect((await progress([...runs], [...jobs])).status).toBe(status)
  })

  it('reads runs and their job steps from GitHub', async () => {
    const answers: Record<string, unknown> = {
      runs: {
        workflow_runs: [
          {
            id: 7,
            head_sha: 'a',
            created_at: '2026-12-30T10:00:00Z',
            run_started_at: '2026-12-30T10:00:00Z',
            updated_at: '2026-12-30T10:06:00Z',
            status: 'completed',
            conclusion: 'success',
          },
        ],
      },
      jobs: {
        jobs: [
          {
            name: 'check',
            status: 'in_progress',
            conclusion: null,
            steps: [
              { name: 'Run npm run validate', status: 'completed', conclusion: 'success' },
              { name: 'Run npm run build', status: 'in_progress', conclusion: null },
              { name: 'Run npm run smoke', status: 'queued', conclusion: null },
              { name: 'Upload', status: 'completed', conclusion: 'failure' },
            ],
          },
        ],
      },
    }
    const fetch = vi.fn((url: string | URL | Request) =>
      Promise.resolve(
        Response.json(
          answers[
            (url instanceof Request ? url.url : url.toString()).includes('/runs/7/jobs')
              ? 'jobs'
              : 'runs'
          ],
        ),
      ),
    )
    const repo = github({ token: 't', repository: 'owner/site', fetch })
    expect(await repo.runs()).toEqual([
      { id: 7, commit: 'a', at: '2026-12-30T10:00:00Z', state: 'passed', seconds: 360 },
    ])
    expect((await repo.jobs(7))[0]?.steps.map((step) => step.state)).toEqual([
      'done',
      'running',
      'waiting',
      'failed',
    ])
  })

  it('gives the usual time as the middle of the last five successful deploys', async () => {
    const runs = [300, 420, 360, 900, 330, 2000].map((seconds, index) =>
      run(String(index), 'passed', undefined, seconds),
    )
    expect(await progress([run('f', 'failed'), ...runs])).toMatchObject({ usual: 360 })
    expect(await progress([run('a', 'running')])).not.toHaveProperty('usual')
  })

  it.each([
    ['the newest version once its deploy passes', [run('c', 'passed')], 'c'],
    ['the version before a failed build', [run('c', 'failed'), run('b', 'passed')], 'b'],
    ['nothing while the only deploy runs', [run('c', 'running')], undefined],
    ['a version older than every listed deploy', [run('x', 'passed')], 'c'],
  ] as const)('marks %s as on the website', (_, runs, live) => {
    const versions = ['c', 'b', 'a'].map((commit) => ({
      commit,
      at: '2026-12-01T00:00:00Z',
      message: '',
    }))
    expect(markLive(versions, runs).find((version) => version.live)?.commit).toBe(live)
  })

  it('lists older editor publishes without the email they once carried', () => {
    const versions = [
      { commit: 'a', at: '2026-12-01T00:00:00Z', message: 'Publish by e@example.com: order.json' },
    ]
    expect(markLive(versions, [])[0].message).toBe('ATL editor: order.json')
  })
})

describe('editor check', () => {
  const as = (token?: Record<string, unknown>) =>
    ({ auth: token && { uid: 'u1', token: { email: 'e@example.com', ...token } } }) as Parameters<
      typeof requireEditor
    >[0]

  it.each([
    ['signed out', undefined],
    ['an unverified editor', { email_verified: false, editor: true }],
    ['a verified non-editor', { email_verified: true }],
    ['an editor without an email', { email: undefined, email_verified: true, editor: true }],
    [
      'an editor whose email changed after the grant',
      { email_verified: true, editor: true, editorEmail: 'before@example.com' },
    ],
  ])('refuses %s', (_, token) => {
    expect(() => requireEditor(as(token))).toThrow('Only editors')
  })

  it('accepts a verified editor', () => {
    expect(
      requireEditor(as({ email_verified: true, editor: true, editorEmail: 'e@example.com' })),
    ).toEqual({
      uid: 'u1',
      email: 'e@example.com',
    })
  })
})

describe('rate limit', () => {
  it('allows a number of calls per person per window', () => {
    let time = 0
    const allow = rateLimit(2, 60_000, () => time)

    expect([allow('a'), allow('a'), allow('a'), allow('b')]).toEqual([true, true, false, true])
    time = 60_000
    expect(allow('a')).toBe(true)
  })
})
