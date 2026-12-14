import { photoFolder, referencedImages } from '../../../shared/schema/photos.ts'
import type {
  ContentFile,
  PublishRequest,
  PublishResult,
  PublishStatus,
} from '../../../shared/schema/publish.ts'
import { validateContent, type Problem } from '../../../shared/schema/validate.ts'
import { GithubError, type Repo, type Run } from './github.ts'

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

function message(paths: string[], editor: string) {
  const shown = paths.slice(0, 3).join(', ')
  const more = paths.length > 3 ? ` and ${String(paths.length - 3)} more` : ''
  return `Publish by ${editor}: ${shown}${more}`
}

export async function publish(
  repo: Repo,
  photoReady: PhotoReady,
  request: PublishRequest,
  editor: string,
): Promise<PublishResult> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const snapshot = await repo.read()
    const next = plan(snapshot.files, request)
    if (next.kind === 'unchanged') return { outcome: 'unchanged', commit: snapshot.commit }
    if (next.kind === 'changed-elsewhere') return { outcome: next.kind, files: next.files }

    const errors = await problems(next.next, next.write, photoReady)
    if (errors.length > 0) return { outcome: 'invalid', errors }

    const result = await repo.commit({
      parent: snapshot.commit,
      message: message([...Object.keys(next.write), ...next.remove], editor),
      write: next.write,
      remove: next.remove,
    })
    if (result.kind === 'committed') return { outcome: 'published', commit: result.commit }
  }
  throw new GithubError(`The ${String(ATTEMPTS)} attempts all found main had moved`)
}

export function deployStatus(commit: string, runs: readonly Run[]): PublishStatus {
  const own = runs.findIndex((run) => run.commit === commit)
  if (own === -1) return 'saved'
  const since = runs.slice(0, own + 1)
  if (since.some((run) => run.state === 'passed')) return 'live'
  if (since.some((run) => run.state === 'running')) return 'building'
  return 'failed'
}
