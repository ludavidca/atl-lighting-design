import type { ContentSnapshot } from '../../../../shared/schema/publish'
import { changes, startDraft, type Draft } from './draft'

export interface RestoreSummary {
  back: string[]
  revert: string[]
  gone: string[]
}

export function restoreDraft(now: ContentSnapshot, then: ContentSnapshot): Draft {
  const edits: Record<string, unknown> = {}
  for (const [path, file] of Object.entries(then.files)) edits[path] = JSON.parse(file.text)
  for (const path of Object.keys(now.files)) if (!(path in then.files)) edits[path] = null
  const draft = { ...startDraft(now), edits }
  const kept = new Set(changes(draft).map((change) => change.path))
  return {
    ...draft,
    edits: Object.fromEntries(Object.entries(edits).filter(([path]) => kept.has(path))),
  }
}

export function landedIn(restored: Draft, now: ContentSnapshot): boolean {
  return changes(restored).every(({ path, text }) => (now.files[path]?.text ?? null) === text)
}

export function summarise(draft: Draft): RestoreSummary {
  const summary: RestoreSummary = { back: [], revert: [], gone: [] }
  for (const { path, version, text } of changes(draft)) {
    if (text === null) summary.gone.push(path)
    else if (version === null) summary.back.push(path)
    else summary.revert.push(path)
  }
  return summary
}

const FROM_EDITOR = /^ATL editor: /

export const fromEditor = (message: string) => FROM_EDITOR.test(message)
