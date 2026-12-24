import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { awards, news, project } from '../../shared/schema/content.ts'
import { readContent } from '../../scripts/lib/content-files.ts'
import { parseV1 } from '../../scripts/migrate/parse.ts'
import { matches, readJson, v1File } from '../../scripts/migrate/schema.ts'
import { balances, compareWithOldSite, type NewContent } from './old-site.ts'

const { values } = parseArgs({
  options: {
    v1: { type: 'string' },
    out: { type: 'string' },
    base: { type: 'string', default: 'origin/main' },
  },
})
if (!values.v1 || !values.out) {
  console.error(
    'Usage: npm run audit:content -- --v1 <old atl.json> --out <report.md> [--base <git ref>]',
  )
  process.exit(1)
}

const content = readContent('content')
if (content.kind !== 'read') throw new Error('content has links')
const files = content.files
const now: NewContent = {
  projects: Object.entries(files)
    .filter(([path]) => path.startsWith('projects/'))
    .map(([, text]) => project.parse(JSON.parse(text))),
  news: Object.entries(files)
    .filter(([path]) => path.startsWith('news/'))
    .map(([, text]) => news.parse(JSON.parse(text))),
  awards: awards.parse(JSON.parse(files['awards.json'] ?? '{}')).awards,
}
const comparison = compareWithOldSite(
  parseV1(readJson(values.v1, v1File)),
  readJson('scripts/migrate/matches.json', matches),
  now,
)

type Leaf = [string, string]
const englishLeaves = (value: unknown, path: string[] = []): Leaf[] => {
  if (Array.isArray(value)) return value.flatMap((v, i) => englishLeaves(v, [...path, String(i)]))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, v]) =>
      key === 'en' && typeof v === 'string'
        ? [[[...path, key].join('.'), v] as Leaf]
        : englishLeaves(v, [...path, key]),
    )
  return []
}
const edits = Object.entries(files).flatMap(([path, text]) => {
  let before: string
  try {
    before = execFileSync('git', ['show', `${values.base}:content/${path}`], { encoding: 'utf8' })
  } catch {
    return []
  }
  const old = new Map(englishLeaves(JSON.parse(before)))
  return englishLeaves(JSON.parse(text)).flatMap(([field, after]) => {
    const was = old.get(field)
    return was !== undefined && was !== after ? [{ path, field, before: was, after }] : []
  })
})

const quote = (text: string) => (text ? `“${text.replace(/\n+/g, ' ¶ ')}”` : '(none)')
const lines = [
  '## Grammar changes',
  '',
  `${String(edits.length)} fields changed against \`${values.base}\`, English only.`,
  '',
  ...edits.flatMap(({ path, field, before, after }) => [
    `- \`${path}\` ${field}`,
    `  - before: ${quote(before)}`,
    `  - after: ${quote(after)}`,
  ]),
  '',
  '## Against the old English site',
  '',
  `Old site: ${String(comparison.old.length)} items. Kept ${String(comparison.kept.length)}, removed ${String(comparison.removed.length)}, added ${String(comparison.added.length)}. New site: ${String(comparison.kept.length + comparison.added.length)} items. ${balances(comparison, now) ? 'Old + added − removed = new, and every removal is listed.' : 'THE COUNTS DO NOT BALANCE, OR A REMOVAL IS NOT LISTED.'}`,
  '',
  '### Removed',
  '',
  ...comparison.removed.map(
    ({ kind, key, reason }) => `- ${kind} \`${key}\`: ${reason ?? 'NOT LISTED AS LEFT OUT'}`,
  ),
  '',
  '### Added',
  '',
  ...comparison.added.map(({ kind, slug }) => `- ${kind} \`${slug}\``),
  '',
  '### Changed',
  '',
  ...comparison.kept
    .filter(({ changes }) => changes.length > 0)
    .flatMap(({ kind, key, slug, changes }) => [
      `- ${kind} \`${slug}\` (old \`${key}\`)`,
      ...changes.flatMap(({ field, before, after }) => [
        `  - ${field} before: ${quote(before)}`,
        `    ${field} after: ${quote(after)}`,
      ]),
    ]),
  '',
  '### Unchanged',
  '',
  ...comparison.kept
    .filter(({ changes }) => changes.length === 0)
    .map(({ kind, slug }) => `- ${kind} \`${slug}\``),
  '',
  '## Translated fields',
  '',
  `${String(comparison.translated.length)} fields are machine translations.`,
  '',
  ...comparison.translated.map(
    ({ kind, slug, field, direction }) => `- ${kind} \`${slug}\` ${field}: ${direction}`,
  ),
  '',
]
writeFileSync(values.out, lines.join('\n'))
console.log(`Wrote ${values.out}`)
if (!balances(comparison, now)) process.exit(1)
