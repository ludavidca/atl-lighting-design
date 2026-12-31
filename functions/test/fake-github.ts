import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { Commit, Repo, Run } from '../src/editor/github.ts'
import type { Version } from '../../shared/schema/publish.ts'

const blob = (text: string) =>
  createHash('sha256')
    .update(`blob ${String(Buffer.byteLength(text))}\0${text}`)
    .digest('hex')

export function fakeGithub(start: Record<string, string>) {
  const files = new Map(Object.entries(start))
  const commits: Commit[] = []
  const runs: Run[] = []
  let head = '0'.repeat(64)
  let failures = 0
  const snapshots = new Map<string, Map<string, string>>([[head, new Map(files)]])
  const versions: Version[] = [{ commit: head, at: new Date().toISOString(), message: 'Start' }]
  const remember = (message: string) => {
    snapshots.set(head, new Map(files))
    versions.unshift({ commit: head, at: new Date().toISOString(), message })
  }

  const repo: Repo = {
    read: (commit) => {
      const found = commit === undefined ? files : snapshots.get(commit)
      if (!found) return Promise.reject(new Error('Commit not found'))
      return Promise.resolve({
        commit: commit ?? head,
        files: Object.fromEntries(
          [...found].map(([path, text]) => [path, { version: blob(text), text }]),
        ),
      })
    },
    history: () => Promise.resolve(versions),
    onMain: (commit) => Promise.resolve(snapshots.has(commit)),
    commit: (change) => {
      if (failures > 0) {
        failures--
        return Promise.reject(new Error('GitHub is down'))
      }
      if (change.parent !== head) return Promise.resolve({ kind: 'moved' })
      for (const [path, text] of Object.entries(change.write)) files.set(path, text)
      for (const path of change.remove) files.delete(path)
      commits.push(change)
      head = blob(String(commits.length))
      remember(change.message)
      return Promise.resolve({ kind: 'committed', commit: head })
    },
    runs: () => Promise.resolve(runs),
    jobs: () => Promise.resolve([]),
  }

  return {
    repo,
    files,
    commits,
    version: (path: string) => blob(files.get(path) ?? ''),
    failNextCommit: () => {
      failures++
    },
    codeCommit: () => {
      head = blob(`code ${String(snapshots.size)}`)
      snapshots.set(head, new Map(files))
      return head
    },
    editElsewhere: (path: string, text: string) => {
      files.set(path, text)
      head = blob(`elsewhere ${text}`)
      remember(`Edit ${path}`)
    },
    serve: (port: number) =>
      serve(repo, port, {
        'fail-next-commit': () => {
          failures++
        },
        'build-failed': () => {
          runs.unshift({
            id: runs.length + 1,
            commit: head,
            at: new Date().toISOString(),
            state: 'failed',
          })
        },
        file: (path: string) => files.get(path),
        'edit-elsewhere': (path: string) => {
          files.set(path, `${files.get(path) ?? ''}\n`)
          head = blob(`elsewhere ${String(commits.length)} ${path}`)
          remember(`Edit ${path}`)
        },
      }),
  }
}

interface GraphqlCommit {
  expectedHeadOid: string
  message: { headline: string }
  fileChanges: { additions: { path: string; contents: string }[]; deletions: { path: string }[] }
}

const strip = (path: string) => path.replace(/^content\//, '')

type Controls = Partial<Record<string, (path: string) => unknown>>

const GITHUB_STATE: Record<Run['state'], { status: string; conclusion: string | null }> = {
  running: { status: 'in_progress', conclusion: null },
  passed: { status: 'completed', conclusion: 'success' },
  failed: { status: 'completed', conclusion: 'failure' },
}

function serve(repo: Repo, port: number, controls: Controls): Promise<Server> {
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString()
    })
    request.on('end', () => void answer())
    async function answer() {
      const reply = (value: unknown) => response.end(JSON.stringify(value))
      try {
        const control = /^\/fake\/([a-z-]+)\?path=(.*)$/.exec(request.url ?? '')
        if (control) {
          const [, name = '', path = ''] = control
          return reply(controls[name]?.(decodeURIComponent(path)) ?? {})
        }
        if (request.url?.includes('/commits?')) {
          const versions = await repo.history()
          return reply(
            versions.map(({ commit, at, message }) => ({
              sha: commit,
              commit: { message, committer: { date: at } },
            })),
          )
        }
        const compare = /\/compare\/([^.]+)\.\.\./.exec(request.url ?? '')
        if (compare) {
          if (compare[1] && (await repo.onMain(compare[1]))) return reply({ status: 'ahead' })
          response.statusCode = 404
          return reply({})
        }
        if (request.url?.includes('/jobs')) return reply({ jobs: [] })
        if (request.url?.includes('/actions/')) {
          const runs = await repo.runs()
          return reply({
            workflow_runs: runs.map((run) => ({
              id: run.id,
              head_sha: run.commit,
              created_at: run.at,
              ...GITHUB_STATE[run.state],
            })),
          })
        }
        const { query, variables } = JSON.parse(body) as {
          query: string
          variables: { input?: GraphqlCommit; expression?: string }
        }
        const expression = variables.expression
        const snapshot = await repo.read(
          expression === undefined || expression.startsWith('refs/') ? undefined : expression,
        )
        if (variables.input) {
          const { input } = variables
          const result = await repo.commit({
            parent: input.expectedHeadOid,
            message: input.message.headline,
            write: Object.fromEntries(
              input.fileChanges.additions.map(({ path, contents }) => [
                strip(path),
                Buffer.from(contents, 'base64').toString(),
              ]),
            ),
            remove: input.fileChanges.deletions.map(({ path }) => strip(path)),
          })
          if (result.kind === 'moved') return reply({ errors: [{ type: 'STALE_DATA' }] })
          return reply({ data: { createCommitOnBranch: { commit: { oid: result.commit } } } })
        }
        const entries = Object.entries(snapshot.files).map(([path, file]) => ({
          path: `content/${path}`,
          type: 'blob',
          object: { oid: file.version, text: file.text, isTruncated: false },
        }))
        if (query.includes('file(')) {
          const object = { oid: snapshot.commit, file: { object: { entries } } }
          return reply({ data: { repository: { object } } })
        }
        reply({ data: { repository: { ref: { target: { oid: snapshot.commit } } } } })
      } catch {
        response.statusCode = 500
        response.end()
      }
    }
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () => {
      resolve(server)
    }),
  )
}
