import type { ContentSnapshot, PublishRequest } from '../../../../shared/schema/publish'

export interface Draft {
  base: ContentSnapshot
  edits: Record<string, unknown>
}

export type Change = PublishRequest['changes'][number]

export const serialise = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

export function startDraft(base: ContentSnapshot): Draft {
  return { base, edits: {} }
}

export function readFile(draft: Draft, path: string): unknown {
  if (Object.hasOwn(draft.edits, path)) return draft.edits[path]
  const file = draft.base.files[path]
  return file === undefined ? null : JSON.parse(file.text)
}

export function writeFile(draft: Draft, path: string, value: unknown): Draft {
  return { ...draft, edits: { ...draft.edits, [path]: value } }
}

export function filePaths(draft: Draft): string[] {
  const paths = new Set([...Object.keys(draft.base.files), ...Object.keys(draft.edits)])
  return [...paths].filter((path) => readFile(draft, path) !== null).sort()
}

export function changes(draft: Draft): Change[] {
  return Object.entries(draft.edits).flatMap(([path, value]): Change[] => {
    const base = draft.base.files[path]
    const text = value === null ? null : serialise(value)
    if (base === undefined) return text === null ? [] : [{ path, version: null, text }]
    if (text !== null && text === serialise(JSON.parse(base.text))) return []
    return [{ path, version: base.version, text }]
  })
}

export function draftTexts(draft: Draft): Record<string, string> {
  return Object.fromEntries(
    filePaths(draft).map((path) => [path, serialise(readFile(draft, path))]),
  )
}

export function rebase(draft: Draft | undefined, fresh: ContentSnapshot): Draft {
  if (draft && changes(draft).length > 0) return draft
  return startDraft(fresh)
}
