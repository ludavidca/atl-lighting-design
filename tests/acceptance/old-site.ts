import type { Awards, News, Project } from '../../shared/schema/content.ts'
import type { V1 } from '../../scripts/migrate/parse.ts'
import type { Matches } from '../../scripts/migrate/schema.ts'

type Kind = 'project' | 'news' | 'award'

interface Change {
  field: string
  before: string
  after: string
}

export interface Comparison {
  old: { kind: Kind; key: string }[]
  kept: { kind: Kind; key: string; slug: string; changes: Change[] }[]
  added: { kind: Kind; slug: string }[]
  removed: { kind: Kind; key: string; reason: string | undefined }[]
  translated: { kind: Kind; slug: string; field: string; direction: 'cn → en' | 'en → cn' }[]
}

export interface NewContent {
  projects: Project[]
  news: News[]
  awards: Awards['awards']
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map(tidy)
    .filter(Boolean)
const newsText = (item: News) =>
  item.body.flatMap((block) => (block.type === 'paragraph' ? paragraphs(block.text.en) : []))

function paragraphChanges(field: string, before: string[], after: string[]): Change[] {
  const left = before.filter((line) => !after.includes(line))
  const right = after.filter((line) => !before.includes(line))
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => ({
    field,
    before: left[i] ?? '',
    after: right[i] ?? '',
  }))
}

const changed = (field: string, before: string, after: string): Change[] =>
  tidy(before) === tidy(after) ? [] : [{ field, before, after }]

export function compareWithOldSite(v1: V1, matches: Matches, now: NewContent): Comparison {
  const excluded = new Map(matches.excluded.map(({ ref, reason }) => [ref, reason]))
  const old = [
    ...v1.projects.map(({ key }) => ({ kind: 'project' as const, key })),
    ...v1.news.map(({ key }) => ({ kind: 'news' as const, key })),
    ...v1.awards.flatMap(({ names }) => names.map((key) => ({ kind: 'award' as const, key }))),
  ]
  const slugOf = (kind: Kind, key: string) => {
    if (kind === 'project') return matches.projects.find((m) => m.v1 === key)?.slug
    if (kind === 'news') return matches.news.find((m) => m.v1 === key)?.slug
    return matches.awards.find((m) => m.v1 === key)?.id
  }
  const live = {
    project: new Map(now.projects.map((item) => [item.slug, item])),
    news: new Map(now.news.map((item) => [item.slug, item])),
    award: new Map(now.awards.map((item) => [item.id, item])),
  }

  const kept: Comparison['kept'] = []
  const removed: Comparison['removed'] = []
  for (const { kind, key } of old) {
    const slug = slugOf(kind, key)
    const reason = excluded.get(`v1:${key}`)
    if (!slug || !live[kind].has(slug)) {
      removed.push({ kind, key, reason })
      continue
    }
    kept.push({ kind, key, slug, changes: changesOf(v1, kind, key, slug, now) })
  }

  const keptSlugs = new Set(kept.map(({ kind, slug }) => `${kind}:${slug}`))
  const added = (['project', 'news', 'award'] as const).flatMap((kind) =>
    [...live[kind].keys()]
      .filter((slug) => !keptSlugs.has(`${kind}:${slug}`))
      .map((slug) => ({ kind, slug })),
  )

  const translated = [
    ...now.projects.map((item) => ({ kind: 'project' as const, item })),
    ...now.news.map((item) => ({ kind: 'news' as const, item })),
  ].flatMap(({ kind, item }) =>
    item.machineTranslated.map((field) => ({
      kind,
      slug: item.slug,
      field,
      direction: field.endsWith('.en') ? ('cn → en' as const) : ('en → cn' as const),
    })),
  )

  return { old, kept, added, removed, translated }
}

function changesOf(v1: V1, kind: Kind, key: string, slug: string, now: NewContent): Change[] {
  if (kind === 'project') {
    const before = v1.projects.find((p) => p.key === key)
    const after = now.projects.find((p) => p.slug === slug)
    if (!before || !after) return []
    return [
      ...changed('location', before.location, after.location.en),
      ...changed('year', String(before.year), String(after.year ?? '')),
      ...paragraphChanges(
        'description',
        paragraphs(before.description),
        paragraphs(after.description?.en ?? ''),
      ),
    ]
  }
  if (kind === 'news') {
    const before = v1.news.find((n) => n.key === key)
    const after = now.news.find((n) => n.slug === slug)
    if (!before || !after) return []
    return [
      ...changed('date', before.date ?? '', after.date),
      ...paragraphChanges('body', paragraphs(before.article), newsText(after)),
    ]
  }
  const after = now.awards.find((a) => a.id === slug)
  return after ? changed('name', key, `${after.name.en} (${after.body} ${String(after.year)})`) : []
}

export function balances({ old, kept, added, removed }: Comparison, now: NewContent): boolean {
  const newCount = now.projects.length + now.news.length + now.awards.length
  return (
    removed.every(({ reason }) => reason !== undefined) &&
    kept.length + removed.length === old.length &&
    kept.length + added.length === newCount
  )
}
