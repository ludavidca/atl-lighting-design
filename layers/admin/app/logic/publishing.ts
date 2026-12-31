import type { Text } from '../../../../shared/schema/content'
import { MESSAGES } from '../../../../shared/schema/messages'
import type { PublishResult, PublishStatus } from '../../../../shared/schema/publish'
import { validateContent, type Problem } from '../../../../shared/schema/validate'
import {
  changes,
  draftTexts,
  readContentFile,
  readFile,
  serialise,
  startDraft,
  type Draft,
} from './draft'

interface Sent {
  commit: string
  since: number
  usual?: number
}

export type Publishing =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | ({ kind: PublishStatus | 'unchecked' } & Sent)
  | { kind: 'conflict'; files: string[] }
  | { kind: 'invalid'; errors: Problem[] }
  | { kind: 'unreachable'; message: Text }

function isEmpty(draft: Draft, { file, field }: Problem): boolean {
  let value = readFile(draft, file)
  for (const key of field.split('.')) value = (value as Record<string, unknown> | null)?.[key]
  return value === ''
}

export function problems(draft: Draft): Problem[] {
  return validateContent(draftTexts(draft), { photos: 'skip' }).errors.map((problem) =>
    isEmpty(draft, problem) ? { ...problem, message: MESSAGES.required } : problem,
  )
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

export function afterPublish(result: PublishResult, since: number): Publishing {
  switch (result.outcome) {
    case 'published':
    case 'unchanged':
      return { kind: 'saved', commit: result.commit, since }
    case 'changed-elsewhere':
      return { kind: 'conflict', files: result.files }
    case 'invalid':
      return { kind: 'invalid', errors: result.errors }
  }
}

const WAITING = ['saved', 'checking', 'building', 'going-live', 'unchecked'] as const

export function isWaiting(state: Publishing): state is { kind: (typeof WAITING)[number] } & Sent {
  return (WAITING as readonly string[]).includes(state.kind)
}

const SECOND = 1000
const USUAL_SECONDS = 300

export function publishClock(since: number, now: number, usual = USUAL_SECONDS) {
  const seconds = Math.max(0, Math.floor((now - since) / SECOND))
  const shown = `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`
  return {
    shown,
    minutes: Math.max(1, Math.round(usual / 60)),
    slow: seconds > usual * 1.5,
  }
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

const ORDER_FILE = 'order.json'

export function changeLines(draft: Draft): ChangeLine[] {
  const lines = changes(draft).map(({ path, version, text }): ChangeLine => {
    const kind = text === null ? 'deleted' : version === null ? 'added' : 'edited'
    const project = PROJECT_FILE.exec(path)?.[1]
    return project ? { path, kind, project } : { path, kind }
  })
  const comesAndGoes = new Set(
    lines.flatMap((line) => (line.project && line.kind !== 'edited' ? [line.project] : [])),
  )
  const rest = (from: Draft) =>
    serialise(
      Object.entries(readContentFile(from, ORDER_FILE) ?? {}).flatMap(([year, slugs]) => {
        const kept = slugs.filter((slug) => !comesAndGoes.has(slug))
        return kept.length ? [[year, kept]] : []
      }),
    )
  const onlyThem = comesAndGoes.size > 0 && rest(draft) === rest(startDraft(draft.base))
  return onlyThem ? lines.filter((line) => line.path !== ORDER_FILE) : lines
}

const SIDES = ['cn', 'en']
const sideOf = (field: string) => SIDES.findIndex((side) => field.split('.').includes(side))
const baseOf = (field: string) =>
  field
    .split('.')
    .filter((part) => !SIDES.includes(part))
    .join('.')

export function missingByFile(all: readonly Problem[]): { file: string; fields: string[] }[] {
  const files = [...new Set(all.map((problem) => problem.file))]
  return files.map((file) => {
    const fields = [...new Set(all.filter((problem) => problem.file === file).map((p) => p.field))]
    const bases = [...new Set(fields.map(baseOf))]
    const sorted = fields.toSorted(
      (a, b) => bases.indexOf(baseOf(a)) - bases.indexOf(baseOf(b)) || sideOf(a) - sideOf(b),
    )
    return { file, fields: sorted }
  })
}
