import type { Text } from '../../../../shared/schema/content'
import type { PublishResult, PublishStatus } from '../../../../shared/schema/publish'
import { validateContent, type Problem } from '../../../../shared/schema/validate'
import { changes, draftTexts, type Draft } from './draft'

export type Publishing =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: PublishStatus; commit: string }
  | { kind: 'conflict'; files: string[] }
  | { kind: 'invalid'; errors: Problem[] }
  | { kind: 'unreachable'; message: Text }

export function problems(draft: Draft): Problem[] {
  return validateContent(draftTexts(draft), { photos: 'skip' }).errors
}

export function fieldProblems(all: readonly Problem[], file: string): Record<string, Text> {
  const found: Record<string, Text> = {}
  for (const problem of all) {
    if (problem.file === file && !(problem.field in found)) found[problem.field] = problem.message
  }
  return found
}

export function problemFor(found: Record<string, Text>, field: string): Text | undefined {
  return Object.entries(found).find(([path]) => path === field || path.startsWith(`${field}.`))?.[1]
}

export function afterPublish(result: PublishResult): Publishing {
  switch (result.outcome) {
    case 'published':
    case 'unchanged':
      return { kind: 'saved', commit: result.commit }
    case 'changed-elsewhere':
      return { kind: 'conflict', files: result.files }
    case 'invalid':
      return { kind: 'invalid', errors: result.errors }
  }
}

export function isWaiting(
  state: Publishing,
): state is { kind: 'saved' | 'building'; commit: string } {
  return state.kind === 'saved' || state.kind === 'building'
}

export function canPublish(
  draft: Draft,
  pendingUploads: number,
  found: readonly Problem[],
): boolean {
  return changes(draft).length > 0 && pendingUploads === 0 && found.length === 0
}

export interface ChangeLine {
  path: string
  kind: 'added' | 'edited' | 'deleted'
  project?: string
}

const PROJECT_FILE = /^projects\/([^/]+)\.json$/

export function changeLines(draft: Draft): ChangeLine[] {
  return changes(draft).map(({ path, version, text }) => {
    const kind = text === null ? 'deleted' : version === null ? 'added' : 'edited'
    const project = PROJECT_FILE.exec(path)?.[1]
    return project ? { path, kind, project } : { path, kind }
  })
}
