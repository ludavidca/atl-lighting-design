import { photoFolder, referencedImages } from '../../../shared/schema/photos.ts'
import type {
  ContentFile,
  ContentSnapshot,
  DeployProgress,
  ListedVersion,
  PublishRequest,
  PublishResult,
  Version,
} from '../../../shared/schema/publish.ts'
import { validateContent, type Problem } from '../../../shared/schema/validate.ts'
import { refuse } from './access.ts'
import { GithubError, type Job, type Repo, type Run } from './github.ts'

export type PhotoReady = (folder: string) => Promise<boolean>

const ATTEMPTS = 3

type Plan =
  | { kind: 'unchanged' }
  | { kind: 'changed-elsewhere'; files: string[] }
  | {
      kind: 'commit'
      next: Record<string, string>
      write: Record<string, string>
      remove: string[]
    }

function plan(files: Readonly<Record<string, ContentFile>>, request: PublishRequest): Plan {
  const next = new Map(Object.entries(files).map(([path, file]) => [path, file.text]))
  const conflicts: string[] = []
  const write: Record<string, string> = {}
  const remove: string[] = []
  for (const { path, version, text } of request.changes) {
    const current = Object.hasOwn(files, path) ? files[path] : undefined
    if ((current?.text ?? null) === text) continue
    if ((current?.version ?? null) !== version) conflicts.push(path)
    else if (text === null) {
      remove.push(path)
      next.delete(path)
    } else {
      write[path] = text
      next.set(path, text)
    }
  }
  if (conflicts.length > 0) return { kind: 'changed-elsewhere', files: conflicts }
  if (Object.keys(write).length === 0 && remove.length === 0) return { kind: 'unchanged' }
  return { kind: 'commit', next: Object.fromEntries(next), write, remove }
}

async function problems(
  next: Record<string, string>,
  written: Record<string, string>,
  photoReady: PhotoReady,
): Promise<Problem[]> {
  const { errors } = validateContent(next, { photos: 'skip' })
  if (errors.length > 0) return errors

  const folders = new Map(
    referencedImages(written).map(({ image }) => [photoFolder(image), image.id]),
  )
  const missing = new Set<string>()
  for (const [folder, id] of folders) {
    if (!(await photoReady(folder))) missing.add(id)
  }
  if (missing.size === 0) return []
  const known = new Set(
    referencedImages(next)
      .map(({ image }) => image.id)
      .filter((id) => !missing.has(id)),
  )
  return validateContent(next, { photos: known }).errors
}

const EDITOR_NAME = 'ATL editor'
const OLD_EDITOR_MESSAGE = /^Publish by [^:]+: /

function message(paths: string[]) {
  const shown = paths.slice(0, 3).join(', ')
  const more = paths.length > 3 ? ` and ${String(paths.length - 3)} more` : ''
  return `${EDITOR_NAME}: ${shown}${more}`
}

const versionOf = (snapshot: ContentSnapshot, path: string) =>
  Object.hasOwn(snapshot.files, path) ? snapshot.files[path].version : undefined

function changedPaths(before: ContentSnapshot, after: ContentSnapshot): string[] {
  const paths = new Set([...Object.keys(before.files), ...Object.keys(after.files)])
  return [...paths].filter((path) => versionOf(before, path) !== versionOf(after, path)).sort()
}

function alreadyApplied(base: ContentSnapshot, head: ContentSnapshot, request: PublishRequest) {
  const intended = new Map(Object.entries(base.files).map(([path, file]) => [path, file.text]))
  for (const { path, text } of request.changes) {
    if (text === null) intended.delete(path)
    else intended.set(path, text)
  }
  const files = Object.entries(head.files)
  return (
    files.length === intended.size &&
    files.every(([path, file]) => intended.get(path) === file.text)
  )
}

export async function publish(
  repo: Repo,
  photoReady: PhotoReady,
  request: PublishRequest,
): Promise<PublishResult> {
  let base: ContentSnapshot | undefined
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const snapshot = await repo.read()
    if (request.base !== undefined && request.base !== snapshot.commit) {
      if (base === undefined) {
        if (!(await repo.onMain(request.base))) throw refuse('invalid-argument', 'invalid-request')
        base = await repo.read(request.base)
      }
      const moved = changedPaths(base, snapshot)
      if (moved.length > 0)
        return alreadyApplied(base, snapshot, request)
          ? { outcome: 'unchanged', commit: snapshot.commit }
          : { outcome: 'changed-elsewhere', files: moved }
    }
    const next = plan(snapshot.files, request)
    if (next.kind === 'unchanged') return { outcome: 'unchanged', commit: snapshot.commit }
    if (next.kind === 'changed-elsewhere') return { outcome: next.kind, files: next.files }

    const errors = await problems(next.next, next.write, photoReady)
    if (errors.length > 0) return { outcome: 'invalid', errors }

    const result = await repo.commit({
      parent: snapshot.commit,
      message: message([...Object.keys(next.write), ...next.remove]),
      write: next.write,
      remove: next.remove,
    })
    if (result.kind === 'committed') return { outcome: 'published', commit: result.commit }
  }
  throw new GithubError(`The ${String(ATTEMPTS)} attempts all found main had moved`)
}

type Deploy =
  { kind: 'saved' | 'live' } | { kind: 'running'; run: Run } | { kind: 'failed'; runs: Run[] }

function deployStatus(commit: string, runs: readonly Run[]): Deploy {
  const own = runs.findIndex((run) => run.commit === commit)
  if (own === -1) return { kind: 'saved' }
  const since = runs.slice(0, own + 1)
  if (since.some((run) => run.state === 'passed')) return { kind: 'live' }
  const running = since.find((run) => run.state === 'running')
  if (running) return { kind: 'running', run: running }
  return { kind: 'failed', runs: [...new Set([since[0], since[own]])] }
}

const BUILD_STEP = /npm run build/
const HOSTING_STEP = /firebase deploy --only hosting/

function deployStage(jobs: readonly Job[]): 'checking' | 'building' | 'going-live' {
  const check = jobs.find((job) => job.name === 'check')
  const deploy = jobs.find((job) => job.name === 'deploy')
  if (check?.state === 'done' || (deploy && deploy.state !== 'waiting')) return 'going-live'
  const steps = check?.steps ?? []
  const build = steps.findIndex((step) => BUILD_STEP.test(step.name))
  const now = steps.findIndex((step) => step.state !== 'done')
  return build !== -1 && (now === -1 || now >= build) ? 'building' : 'checking'
}

const putOnline = (jobs: readonly Job[]) =>
  jobs.some(
    (job) =>
      job.name === 'deploy' &&
      job.steps.some((step) => HOSTING_STEP.test(step.name) && step.state === 'done'),
  )

const USUAL_FROM = 5

function usualSeconds(runs: readonly Run[]): number | undefined {
  const took = runs
    .flatMap((run) => (run.state === 'passed' && run.seconds ? [run.seconds] : []))
    .slice(0, USUAL_FROM)
    .sort((a, b) => a - b)
  return took.length ? took[Math.floor(took.length / 2)] : undefined
}

async function online(repo: Repo, runs: readonly Run[]): Promise<'live' | 'failed'> {
  for (const run of runs) {
    if (await repo.jobs(run.id).then(putOnline, () => false)) return 'live'
  }
  return 'failed'
}

export async function deployProgress(repo: Repo, commit: string): Promise<DeployProgress> {
  const runs = await repo.runs()
  const usual = usualSeconds(runs)
  const deploy = deployStatus(commit, runs)
  const status =
    deploy.kind === 'running'
      ? await repo.jobs(deploy.run.id).then(deployStage, () => 'building' as const)
      : deploy.kind === 'failed'
        ? await online(repo, deploy.runs)
        : deploy.kind
  return usual === undefined ? { status } : { status, usual }
}

export function markLive(versions: readonly Version[], runs: readonly Run[]): ListedVersion[] {
  const oldest = runs.at(-1)?.at
  const deployed = runs.some((run) => run.state === 'passed')
  const live = versions.find((version) =>
    runs.some((run) => run.commit === version.commit)
      ? deployStatus(version.commit, runs).kind === 'live'
      : deployed && oldest !== undefined && version.at < oldest,
  )
  return versions.map((version) => ({
    ...version,
    message: version.message.replace(OLD_EDITOR_MESSAGE, `${EDITOR_NAME}: `),
    live: version === live,
  }))
}

export async function loadVersion(
  repo: Repo,
  commit?: string,
): Promise<ContentSnapshot | 'unknown'> {
  if (commit === undefined) return repo.read()
  const known = (await repo.history()).some((version) => version.commit === commit)
  return known ? repo.read(commit) : 'unknown'
}
