import type { ContentFile, ContentSnapshot, Version } from '../../../shared/schema/publish.ts'

export interface Run {
  id: number
  commit: string
  at: string
  state: 'running' | 'passed' | 'failed'
  seconds?: number
}

type Progress = 'waiting' | 'running' | 'done' | 'failed'

export interface Job {
  name: string
  state: Progress
  steps: { name: string; state: Progress }[]
}

export interface Commit {
  parent: string
  message: string
  write: Record<string, string>
  remove: string[]
}

type CommitResult = { kind: 'committed'; commit: string } | { kind: 'moved' }

export interface Repo {
  read(commit?: string): Promise<ContentSnapshot>
  history(): Promise<Version[]>
  onMain(commit: string): Promise<boolean>
  commit(change: Commit): Promise<CommitResult>
  runs(): Promise<Run[]>
  jobs(run: number): Promise<Job[]>
}

export class GithubError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

const BRANCH = 'main'
const FOLDER = 'content'
const WORKFLOW = 'deploy.yml'

interface Options {
  token: string
  repository: string
  api?: string
  fetch?: typeof globalThis.fetch
}

interface Entry {
  path: string
  type: string
  object: { oid?: string; text?: string | null; isTruncated?: boolean; entries?: Entry[] } | null
}

const BLOB = '... on Blob { oid text isTruncated }'
const READ = `query($owner: String!, $name: String!, $expression: String!, $path: String!) {
  repository(owner: $owner, name: $name) {
    object(expression: $expression) {
      oid
      ... on Commit {
        file(path: $path) {
          object { ... on Tree { entries { path type object { ${BLOB}
            ... on Tree { entries { path type object { ${BLOB} } } } } } } }
        }
      }
    }
  }
}`
const HEAD = `query($owner: String!, $name: String!, $ref: String!) {
  repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid } } }
}`
const COMMIT = `mutation($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`

interface HeadData {
  repository: { ref: { target: { oid: string } } | null } | null
}

interface ReadData {
  repository: {
    object: { oid: string; file?: { object: { entries?: Entry[] } | null } | null } | null
  } | null
}

const HISTORY_LENGTH = 30

const FAILED = new Set(['failure', 'cancelled', 'timed_out', 'startup_failure'])

const progress = ({
  status,
  conclusion,
}: {
  status: string
  conclusion?: string | null
}): Progress =>
  status !== 'completed'
    ? status === 'in_progress'
      ? 'running'
      : 'waiting'
    : FAILED.has(conclusion ?? '')
      ? 'failed'
      : 'done'

export function github({
  token,
  repository,
  api = 'https://api.github.com',
  fetch = globalThis.fetch,
}: Options): Repo {
  const [owner, name] = repository.split('/')
  const ref = `refs/heads/${BRANCH}`

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response
    try {
      response = await fetch(`${api}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'atl-lighting-design-editor',
        },
        signal: AbortSignal.timeout(20_000),
      })
    } catch {
      throw new GithubError('GitHub could not be reached')
    }
    if (!response.ok)
      throw new GithubError(`GitHub answered ${String(response.status)}`, response.status)
    return (await response.json()) as T
  }

  async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const body = await call<{ data?: T; errors?: unknown[] }>('/graphql', {
      method: 'POST',
      body: JSON.stringify({ query, variables }),
    })
    if (body.errors?.length || !body.data) throw new GithubError('GitHub refused the request')
    return body.data
  }

  async function head(): Promise<string> {
    const data = await graphql<HeadData>(HEAD, { owner, name, ref })
    const oid = data.repository?.ref?.target.oid
    if (!oid) throw new GithubError(`Branch ${BRANCH} not found`)
    return oid
  }

  return {
    async read(commit) {
      const expression = commit ?? ref
      const data = await graphql<ReadData>(READ, { owner, name, expression, path: FOLDER })
      const target = data.repository?.object
      if (!target) throw new GithubError(`${commit ? 'Commit' : `Branch ${BRANCH}`} not found`)
      const files: Record<string, ContentFile> = {}
      const visit = (entries: Entry[] = []) => {
        for (const entry of entries) {
          if (entry.type === 'tree') visit(entry.object?.entries)
          if (entry.type !== 'blob' || !entry.path.endsWith('.json')) continue
          const { oid, text, isTruncated } = entry.object ?? {}
          if (!oid || typeof text !== 'string' || isTruncated) {
            throw new GithubError(`Could not read ${entry.path}`)
          }
          files[entry.path.slice(FOLDER.length + 1)] = { version: oid, text }
        }
      }
      visit(target.file?.object?.entries)
      return { commit: target.oid, files }
    },

    async commit({ parent, message, write, remove }) {
      const input = {
        branch: { repositoryNameWithOwner: repository, branchName: BRANCH },
        expectedHeadOid: parent,
        message: { headline: message },
        fileChanges: {
          additions: Object.entries(write).map(([path, text]) => ({
            path: `${FOLDER}/${path}`,
            contents: Buffer.from(text).toString('base64'),
          })),
          deletions: remove.map((path) => ({ path: `${FOLDER}/${path}` })),
        },
      }
      try {
        const data = await graphql<{ createCommitOnBranch: { commit: { oid: string } } }>(COMMIT, {
          input,
        })
        return { kind: 'committed', commit: data.createCommitOnBranch.commit.oid }
      } catch (error) {
        if ((await head()) !== parent) return { kind: 'moved' }
        throw error
      }
    },

    async history() {
      const query = new URLSearchParams({
        sha: BRANCH,
        path: FOLDER,
        per_page: String(HISTORY_LENGTH),
      })
      const body = await call<
        { sha: string; commit: { message: string; committer: { date: string } } }[]
      >(`/repos/${repository}/commits?${query.toString()}`)
      return body.map(({ sha, commit }) => ({
        commit: sha,
        at: commit.committer.date,
        message: commit.message.split('\n')[0] ?? '',
      }))
    },

    async onMain(commit) {
      try {
        const { status } = await call<{ status: string }>(
          `/repos/${repository}/compare/${commit}...${BRANCH}`,
        )
        return status === 'ahead' || status === 'identical'
      } catch (error) {
        if (error instanceof GithubError && (error.status === 404 || error.status === 422))
          return false
        throw error
      }
    },

    async runs() {
      const query = new URLSearchParams({ branch: BRANCH, event: 'push', per_page: '30' })
      const body = await call<{
        workflow_runs: {
          id: number
          head_sha: string
          created_at: string
          run_started_at?: string
          updated_at?: string
          status: string
          conclusion: string | null
        }[]
      }>(`/repos/${repository}/actions/workflows/${WORKFLOW}/runs?${query.toString()}`)
      return body.workflow_runs.map((run) => {
        const state =
          run.status !== 'completed'
            ? 'running'
            : run.conclusion === 'success'
              ? 'passed'
              : 'failed'
        const seconds =
          state === 'passed' && run.updated_at
            ? (Date.parse(run.updated_at) - Date.parse(run.run_started_at ?? run.created_at)) / 1000
            : undefined
        return {
          id: run.id,
          commit: run.head_sha,
          at: run.created_at,
          state,
          ...(seconds !== undefined && seconds > 0 ? { seconds } : {}),
        }
      })
    },

    async jobs(run) {
      const body = await call<{
        jobs: {
          name: string
          status: string
          conclusion: string | null
          steps?: { name: string; status: string; conclusion: string | null }[]
        }[]
      }>(`/repos/${repository}/actions/runs/${String(run)}/jobs?per_page=30`)
      return body.jobs.map((job) => ({
        name: job.name,
        state: progress(job),
        steps: (job.steps ?? []).map((step) => ({ name: step.name, state: progress(step) })),
      }))
    },
  }
}
