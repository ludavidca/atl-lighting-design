import type { z } from 'zod'
import type { awards, Categories, home, Order, Project } from '../../../../shared/schema/content'
import type { ContentSnapshot, PublishRequest } from '../../../../shared/schema/publish'

export type Draftable<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

export type ProjectFile = Draftable<Project, 'cover' | 'hidden' | 'machineTranslated' | 'source'>

interface ContentFiles {
  'categories.json': Categories
  'order.json': Order
  'awards.json': z.input<typeof awards>
  'pages/home.json': z.input<typeof home>
}

export interface Draft {
  base: ContentSnapshot
  edits: Record<string, unknown>
}

export type Change = PublishRequest['changes'][number]

export const serialise = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const sortedKeys = (_key: string, value: unknown): unknown =>
  isRecord(value)
    ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)))
    : value

export const alike = (a: unknown, b: unknown) =>
  JSON.stringify(a, sortedKeys) === JSON.stringify(b, sortedKeys)

export function startDraft(base: ContentSnapshot): Draft {
  return { base, edits: {} }
}

export function readFile(draft: Draft, path: string): unknown {
  if (Object.hasOwn(draft.edits, path)) return draft.edits[path]
  const file = draft.base.files[path]
  return file === undefined ? null : JSON.parse(file.text)
}

export const readContentFile = <P extends keyof ContentFiles>(draft: Draft, path: P) =>
  readFile(draft, path) as ContentFiles[P] | null

export const readProject = (draft: Draft, path: string) =>
  readFile(draft, path) as ProjectFile | null

export function writeFile(draft: Draft, path: string, value: unknown): Draft {
  return { ...draft, edits: { ...draft.edits, [path]: value } }
}

export function discardPath(draft: Draft, path: string, latest = draft.base): Draft {
  const { [path]: _gone, ...edits } = draft.edits
  const { [path]: _old, ...files } = draft.base.files
  const file = latest.files[path]
  return { base: { ...draft.base, files: file ? { ...files, [path]: file } : files }, edits }
}

function putBack(before: Draft, now: Draft, path: string): Draft {
  const { [path]: _now, ...edits } = now.edits
  const { [path]: _newer, ...files } = now.base.files
  const file = before.base.files[path]
  return {
    base: { ...now.base, files: file ? { ...files, [path]: file } : files },
    edits: Object.hasOwn(before.edits, path) ? { ...edits, [path]: before.edits[path] } : edits,
  }
}

export function undoEdit(before: Draft, after: Draft, now: Draft): Draft | undefined {
  const paths = [...new Set([...Object.keys(before.edits), ...Object.keys(after.edits)])].filter(
    (path) => before.edits[path] !== after.edits[path],
  )
  const rebased = Object.keys({ ...before.base.files, ...after.base.files }).filter(
    (path) => before.base.files[path] !== after.base.files[path],
  )
  const moved = (path: string) => now.base.files[path] !== after.base.files[path]
  const changed = (path: string) => !alike(readFile(now, path), readFile(after, path))
  if ([...paths, ...rebased].some(changed) || rebased.some(moved)) return undefined
  const kept = paths.filter((path) => !rebased.includes(path))
  const restored = rebased.reduce((draft, path) => putBack(before, draft, path), now)
  return kept.reduce((draft, path) => writeFile(draft, path, readFile(before, path)), restored)
}

function filePaths(draft: Draft): string[] {
  const paths = new Set([...Object.keys(draft.base.files), ...Object.keys(draft.edits)])
  return [...paths].filter((path) => readFile(draft, path) !== null).sort()
}

export function changes(draft: Draft): Change[] {
  return Object.entries(draft.edits).flatMap(([path, value]): Change[] => {
    const base = draft.base.files[path]
    const text = value === null ? null : serialise(value)
    if (base === undefined) return text === null ? [] : [{ path, version: null, text }]
    if (same(value, base)) return []
    return [{ path, version: base.version, text }]
  })
}

export function draftTexts(draft: Draft): Record<string, string> {
  return Object.fromEntries(
    filePaths(draft).map((path) => [path, serialise(readFile(draft, path))]),
  )
}

const same = (value: unknown, file: ContentSnapshot['files'][string] | undefined) =>
  value === null ? file === undefined : file !== undefined && alike(value, JSON.parse(file.text))

export function rebase(draft: Draft | undefined, fresh: ContentSnapshot): Draft {
  if (!draft) return startDraft(fresh)
  const { files: base } = draft.base
  const edits = Object.fromEntries(
    Object.entries(draft.edits).filter(
      ([path, value]) =>
        !same(value, fresh.files[path]) && (value !== null || base[path] !== undefined),
    ),
  )
  const kept = Object.entries(fresh.files).filter(([path]) => !Object.hasOwn(edits, path))
  const old = Object.keys(edits).flatMap((path) => {
    const file = draft.base.files[path]
    return file ? [[path, file] as const] : []
  })
  return { base: { commit: fresh.commit, files: Object.fromEntries([...kept, ...old]) }, edits }
}

export function draftSnapshot(draft: Draft): ContentSnapshot {
  const files = Object.entries(draftTexts(draft)).map(
    ([path, text]) => [path, { version: draft.base.files[path]?.version ?? '', text }] as const,
  )
  return { commit: draft.base.commit, files: Object.fromEntries(files) }
}

export function keepLaterEdits(sent: Draft, current: Draft, fresh: ContentSnapshot): Draft {
  const later = Object.entries(current.edits).filter(
    ([path, value]) => !Object.hasOwn(sent.edits, path) || !alike(value, sent.edits[path]),
  )
  const known = (path: string) => {
    if (Object.hasOwn(sent.edits, path)) return sent.edits[path]
    const file = current.base.files[path]
    return file ? (JSON.parse(file.text) as unknown) : null
  }
  const stale = later.map(([path]) => path).filter((path) => !same(known(path), fresh.files[path]))
  const files = Object.fromEntries([
    ...Object.entries(fresh.files).filter(([path]) => !stale.includes(path)),
    ...stale.flatMap((path) => {
      const file = current.base.files[path]
      return file ? [[path, file] as const] : []
    }),
  ])
  return { base: { commit: fresh.commit, files }, edits: Object.fromEntries(later) }
}
