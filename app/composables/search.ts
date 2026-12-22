import type { Awards, Categories, Image, News, Order, Project } from '../../shared/schema/content'
import type { Locale } from '../../shared/schema/locales'
import { awardYears } from './useAwards'
import { newestFirst } from './useNews'
import { orderProjects, projectAwards } from './useProjects'
import type { Public } from './usePublicContent'

export interface SearchIndex {
  locale: Locale
  categories: { id: string; name: string; count: number }[]
  projects: {
    slug: string
    title: string
    other: string
    place: string
    line: string
    awards: string[]
    text: string
    cover: Image
  }[]
  news: { slug: string; date: string; title: string; text: string }[]
  awards: { id: string; year: number; name: string; prize: string }[]
}

export interface Piece {
  text: string
  hit: boolean
}

export type Row = { name: Piece[]; meta: Piece[] } & (
  | { kind: 'category'; id: string; count: number }
  | { kind: 'project'; slug: string; cover: Image }
  | { kind: 'news'; slug: string }
  | { kind: 'award'; id: string; year: number }
)

interface Group {
  kind: 'category' | 'projects' | 'news' | 'awards'
  rows: Row[]
}

export interface Found {
  query: boolean
  close: boolean
  groups: Group[]
}

type IndexedProject = Pick<
  Project,
  'slug' | 'category' | 'year' | 'title' | 'location' | 'description' | 'cover'
>
type IndexedNews = Pick<News, 'slug' | 'date' | 'title' | 'body'>

export function buildIndex(input: {
  projects: IndexedProject[]
  order: Order
  categories: Categories
  awards: Public<Awards>
  news: IndexedNews[]
  locale: Locale
  shortlisted: (name: string) => string
}): SearchIndex {
  const { locale } = input
  const other: Locale = locale === 'en' ? 'cn' : 'en'
  const projects = orderProjects(input.projects, input.order)
  const categoryName = new Map(input.categories.map((item) => [item.id, item.name[locale]]))
  const results = new Map(input.awards.awards.map((award) => [award.id, award.result]))
  const prize = (id: string, name: string) =>
    results.get(id) === 'shortlisted' ? input.shortlisted(name) : name
  const join = (parts: (string | number | undefined)[]) => parts.filter(Boolean).join(' · ')

  return {
    locale,
    categories: input.categories
      .map((item) => ({
        id: item.id,
        name: item.name[locale],
        count: projects.filter((project) => project.category === item.id).length,
      }))
      .filter((item) => item.count > 0),
    projects: projects.map((project) => ({
      slug: project.slug,
      title: project.title[locale],
      other: project.title[other],
      place: project.location[locale],
      line: join([project.location[locale], project.year, categoryName.get(project.category)]),
      awards: projectAwards(input.awards, project.slug, locale).map(({ id, name, note }) =>
        join([prize(id, name), note]),
      ),
      text: project.description?.[locale] ?? '',
      cover: project.cover,
    })),
    news: newestFirst(input.news).map((item) => ({
      slug: item.slug,
      date: item.date,
      title: item.title[locale],
      text: item.body
        .flatMap((block) => (block.type === 'paragraph' ? [block.text[locale]] : []))
        .join('\n'),
    })),
    awards: awardYears(input.awards, projects, locale).flatMap(({ year, entries }) =>
      entries
        .filter((entry) => !entry.project)
        .map((entry) => ({
          id: entry.key,
          year,
          name: entry.title[locale],
          prize: join(entry.lines.map(({ id, name }) => prize(id, name[locale]))),
        })),
    ),
  }
}

const SKIPPED = '[\\p{P}\\p{S}]'

interface Query {
  text: string
  pattern: RegExp
}

function fold(value: string): string {
  return value.replace(new RegExp(SKIPPED, 'gu'), '').replace(/\s+/gu, ' ').trim().toLowerCase()
}

function toQuery(input: string): Query {
  const text = fold(input)
  const parts = Array.from(text).map((char) =>
    char === ' ' ? `[\\s${SKIPPED.slice(1, -1)}]+` : char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  )
  return { text, pattern: new RegExp(parts.join(`${SKIPPED}*`), 'iu') }
}

const has = (value: string, query: Query) => query.pattern.test(value)

function mark(value: string, query: Query): Piece[] {
  const found = query.pattern.exec(value)
  if (!found) return [{ text: value, hit: false }]
  const end = found.index + found[0].length
  return [
    { text: value.slice(0, found.index), hit: false },
    { text: found[0], hit: true },
    { text: value.slice(end), hit: false },
  ].filter((piece) => piece.text)
}

function excerpt(value: string, found: RegExpExecArray, locale: Locale): string {
  const [before, after] = locale === 'cn' ? [14, 22] : [30, 56]
  const end = found.index + found[0].length
  let from = Math.max(0, found.index - before)
  let to = Math.min(value.length, end + after)
  if (locale === 'en') {
    if (from > 0) from = Math.min(found.index, value.indexOf(' ', from) + 1)
    if (to < value.length) to = Math.max(end, value.lastIndexOf(' ', to))
  }
  return `${from ? '…' : ''}${value.slice(from, to).trim()}${to < value.length ? '…' : ''}`
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return Infinity
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  let last = b.length
  Array.from(a).forEach((char, i) => {
    let diagonal = i
    let left = i + 1
    const row = [left]
    previous.slice(1).forEach((up, j) => {
      left = Math.min(up + 1, left + 1, diagonal + (char === b[j] ? 0 : 1))
      diagonal = up
      row.push(left)
    })
    previous = row
    last = left
  })
  return last
}

type ProjectEntry = SearchIndex['projects'][number]

const NO_QUERY: Query = { text: '', pattern: /$^/ }

function projectRow(project: ProjectEntry, query: Query, reason = project.line): Row {
  return {
    kind: 'project',
    slug: project.slug,
    cover: project.cover,
    name: mark(project.title, query),
    meta: mark(reason, query),
  }
}

function projectMatch(project: ProjectEntry, query: Query, locale: Locale) {
  if ([project.title, project.other].some((name) => fold(name).startsWith(query.text)))
    return { rank: 1, row: projectRow(project, query) }
  if (has(project.title, query) || has(project.other, query)) {
    return { rank: 2, row: projectRow(project, query) }
  }
  if (has(project.line, query)) return { rank: 3, row: projectRow(project, query) }
  const award = project.awards.find((line) => has(line, query))
  if (award) return { rank: 3, row: projectRow(project, query, award) }
  const found = query.pattern.exec(project.text)
  if (found)
    return { rank: 4, row: projectRow(project, query, excerpt(project.text, found, locale)) }
  return undefined
}

const longWords = (text: string) => text.split(/[^a-z]+/).filter((word) => word.length > 3)

function closeMatches(index: SearchIndex, query: Query): Row[] {
  const typed = longWords(query.text)
  if (!typed.length) return []
  return index.projects
    .map((project) => {
      const words = longWords(fold(`${project.title} ${project.other} ${project.place}`))
      const near = typed.map((word) => {
        const nearest = Math.min(...words.map((name) => distance(word, name)))
        return nearest <= (word.length > 5 ? 2 : 1) ? nearest : Infinity
      })
      return { project, near: near.reduce((sum, value) => sum + value, 0) }
    })
    .filter((item) => item.near < Infinity)
    .sort((a, b) => a.near - b.near)
    .map((item) => projectRow(item.project, NO_QUERY))
}

export function search(index: SearchIndex, input: string): Found {
  const query = toQuery(input)
  if (!query.text) return { query: false, close: false, groups: [] }

  const categories: Row[] = index.categories
    .filter((item) => has(item.name, query))
    .map((item) => ({
      kind: 'category',
      id: item.id,
      count: item.count,
      name: mark(item.name, query),
      meta: [],
    }))

  const projects = index.projects
    .flatMap((project) => projectMatch(project, query, index.locale) ?? [])
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.row)

  const news: Row[] = index.news
    .filter((item) => has(item.title, query) || has(item.text, query))
    .map((item) => ({
      kind: 'news',
      slug: item.slug,
      name: mark(item.title, query),
      meta: [{ text: item.date, hit: false }],
    }))

  const awards: Row[] = index.awards
    .filter((item) => has(`${item.name} · ${item.prize} · ${String(item.year)}`, query))
    .map((item) => ({
      kind: 'award',
      id: item.id,
      year: item.year,
      name: mark(item.name, query),
      meta: mark(`${item.prize} · ${String(item.year)}`, query),
    }))

  const groups = (
    [
      { kind: 'category', rows: categories },
      { kind: 'projects', rows: projects },
      { kind: 'news', rows: news },
      { kind: 'awards', rows: awards },
    ] satisfies Group[]
  ).filter((group) => group.rows.length > 0)
  if (groups.length) return { query: true, close: false, groups }

  const close = closeMatches(index, query)
  return close.length
    ? { query: true, close: true, groups: [{ kind: 'projects', rows: close }] }
    : { query: true, close: false, groups: [] }
}

export interface Target {
  path: string
  query?: Record<string, string>
  hash?: string
}

export function rowTarget(row: Row): Target {
  switch (row.kind) {
    case 'category':
      return { path: '/projects', query: { category: row.id } }
    case 'project':
      return { path: `/projects/${row.slug}` }
    case 'news':
      return { path: `/news/${row.slug}` }
    case 'award':
      return { path: '/awards', hash: `#y${String(row.year)}` }
  }
}

interface SearchRow {
  key: string
  to: string
  name: Piece[]
  meta: Piece[]
  image: Image | undefined
}

export interface SearchGroup {
  key: string
  title: string
  rows: SearchRow[]
}

export interface BrowseItem {
  key: string
  name: string
  to: string
}

export interface SearchView {
  groups: SearchGroup[]
  note: string | undefined
  count: string | undefined
  browse: BrowseItem[]
}

export interface Words {
  say: (key: string, values: Record<string, string | number>) => string
  link: (target: Target) => string
}

function viewRow(row: Row, words: Words): SearchRow {
  const base = { to: words.link(rowTarget(row)), name: row.name, meta: row.meta, image: undefined }
  switch (row.kind) {
    case 'category':
      return {
        ...base,
        key: `category:${row.id}`,
        meta: [{ text: words.say('search.seeAll', { n: row.count }), hit: false }],
      }
    case 'project':
      return { ...base, key: `project:${row.slug}`, image: row.cover }
    case 'news':
      return { ...base, key: `news:${row.slug}` }
    case 'award':
      return { ...base, key: `award:${row.id}` }
  }
}

export function searchView(index: SearchIndex, input: string, words: Words): SearchView {
  const found = search(index, input)
  const groups = found.groups.map((group) => ({
    key: group.kind,
    title:
      group.kind === 'category'
        ? words.say('search.category', {})
        : words.say(`search.${group.kind}`, { n: group.rows.length }),
    rows: group.rows.map((row) => viewRow(row, words)),
  }))
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0)
  const count = total ? words.say('search.count', { n: total }) : undefined
  const typed = input.trim()
  let note: string | undefined
  if (found.close) note = words.say('search.close', { q: typed })
  else if (found.query && !groups.length) note = words.say('search.none', { q: typed })
  const browse = groups.length
    ? []
    : index.categories.map((item) => ({
        key: `category:${item.id}`,
        name: item.name,
        to: words.link({ path: '/projects', query: { category: item.id } }),
      }))
  return { groups, note, count, browse }
}
