import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { Commit, Repo, Run } from '../src/editor/github.ts'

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

  const repo: Repo = {
    read: () =>
      Promise.resolve({
        commit: head,
        files: Object.fromEntries(
          [...files].map(([path, text]) => [path, { version: blob(text), text }]),
        ),
      }),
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
      return Promise.resolve({ kind: 'committed', commit: head })
    },
    runs: () => Promise.resolve(runs),
  }

  return {
    repo,
    files,
    commits,
    version: (path: string) => blob(files.get(path) ?? ''),
    failNextCommit: () => {
      failures++
    },
    editElsewhere: (path: string, text: string) => {
      files.set(path, text)
      head = blob(`elsewhere ${text}`)
    },
    serve: (port: number) =>
      serve(repo, port, {
        'fail-next-commit': () => {
          failures++
        },
        'build-failed': () => {
          runs.unshift({ commit: head, state: 'failed' })
        },
        file: (path: string) => files.get(path),
        'edit-elsewhere': (path: string) => {
          files.set(path, `${files.get(path) ?? ''}\n`)
          head = blob(`elsewhere ${String(commits.length)} ${path}`)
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
        if (request.url?.includes('/actions/')) {
          const runs = await repo.runs()
          return reply({
            workflow_runs: runs.map((run) => ({
              head_sha: run.commit,
              ...GITHUB_STATE[run.state],
            })),
          })
        }
        const { query, variables } = JSON.parse(body) as {
          query: string
          variables: { input?: GraphqlCommit }
        }
        const snapshot = await repo.read()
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
        const file = query.includes('file(') ? { object: { entries } } : undefined
        reply({ data: { repository: { ref: { target: { oid: snapshot.commit, file } } } } })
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
