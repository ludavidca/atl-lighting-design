import type { Text } from '../../../../shared/schema/content'
import { MESSAGES } from '../../../../shared/schema/messages'
import type { PublishResult, PublishStatus } from '../../../../shared/schema/publish'
import { validateContent, type Problem } from '../../../../shared/schema/validate'
import {
  alike,
  changes,
  discardPath,
  draftTexts,
  readContentFile,
  readFile,
  serialise,
  startDraft,
  writeFile,
  type Draft,
} from './draft'
import { withoutSlug } from './editing'

export type Publishing =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: PublishStatus; commit: string }
  | { kind: 'unchecked'; commit: string }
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
): state is { kind: 'saved' | 'building' | 'unchecked'; commit: string } {
  return state.kind === 'saved' || state.kind === 'building' || state.kind === 'unchecked'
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

function placeAsLive(draft: Draft, slug: string): Draft {
  const live = readContentFile(startDraft(draft.base), ORDER_FILE) ?? {}
  const order = withoutSlug(readContentFile(draft, ORDER_FILE) ?? {}, slug)
  const home = Object.entries(live).find(([, slugs]) => slugs.includes(slug))
  if (home) {
    const [year, slugs] = home
    const peers = [...(order[year] ?? [])]
    peers.splice(Math.min(slugs.indexOf(slug), peers.length), 0, slug)
    order[year] = peers
  }
  return settle(draft, ORDER_FILE, order)
}

function settle(draft: Draft, path: string, value: unknown): Draft {
  return alike(value, readFile(startDraft(draft.base), path))
    ? discardPath(draft, path)
    : writeFile(draft, path, value)
}

function relink(draft: Draft, slug: string): Draft {
  const live = startDraft(draft.base)
  const liveAwards = readContentFile(live, 'awards.json')?.awards ?? []
  const awards = readContentFile(draft, 'awards.json')
  const linked = (id: string) =>
    liveAwards.find((award) => award.id === id)?.projects?.includes(slug) === true
  let next = awards
    ? settle(draft, 'awards.json', {
        ...awards,
        awards: awards.awards.map((award) =>
          linked(award.id) && !award.projects?.includes(slug)
            ? { ...award, projects: [...(award.projects ?? []), slug] }
            : award,
        ),
      })
    : draft
  const liveSlides = readContentFile(live, 'pages/home.json')?.slides ?? []
  const home = readContentFile(next, 'pages/home.json')
  const pointed = (id: string) =>
    liveSlides.some((slide) => slide.image.id === id && slide.project === slug)
  if (home)
    next = settle(next, 'pages/home.json', {
      ...home,
      slides: home.slides.map((slide) =>
        slide.project === undefined && pointed(slide.image.id)
          ? { ...slide, project: slug }
          : slide,
      ),
    })
  return next
}

export function discardLine(draft: Draft, line: ChangeLine): Draft {
  let next = discardPath(draft, line.path)
  if (!line.project) return next
  if (Object.hasOwn(draft.edits, ORDER_FILE)) next = placeAsLive(next, line.project)
  return line.kind === 'deleted' ? relink(next, line.project) : next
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
