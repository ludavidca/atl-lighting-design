import type { Awards, Categories, Image, News, Order, Project } from '../../shared/schema/content'
import type { Locale } from '../../shared/schema/locales'
import { awardYears } from './useAwards'
import { newestFirst, newsDate } from './useNews'
import { orderProjects, prizeText, projectAwards } from './useProjects'
import type { Public } from './usePublicContent'

export interface SearchIndex {
  locale: Locale
  categories: { id: string; name: string; count: number }[]
  projects: {
    slug: string
    title: string
    other: string
    place: string
    otherPlace: string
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
      otherPlace: project.location[other],
      line: join([project.location[locale], project.year, categoryName.get(project.category)]),
      awards: projectAwards(input.awards, project.slug, locale).map((award) =>
        join([prizeText(award, input.shortlisted), award.note]),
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
          name: entry.title,
          prize: join(entry.lines.map((line) => prizeText(line, input.shortlisted))),
        })),
    ),
  }
}

const JOINED = "['’‘`]"
const BREAK = '[\\s\\p{P}\\p{S}]'
const CHINESE = /\p{Script=Han}/u

interface Term {
  whole: RegExp
  alone: RegExp
  parts: RegExp[]
}

interface Query {
  text: string
  terms: Term[]
  phrase: RegExp | undefined
}

interface Span {
  start: number
  end: number
}

function fold(value: string): string {
  return value
    .replace(new RegExp(JOINED, 'gu'), '')
    .replace(new RegExp(`${BREAK}+`, 'gu'), ' ')
    .trim()
    .toLowerCase()
}

const spaced = (text: string, between: string) => Array.from(text).join(`${between}*`)
const fromWordStart = (body: string, after = '') =>
  new RegExp(`((?:^|[^a-z0-9'’])['’]*)${body}${after}`, 'iu')

function toTerm(text: string): Term {
  if (!CHINESE.test(text)) {
    const body = spaced(text, '[\\p{P}\\p{S}]')
    return { whole: fromWordStart(body), alone: fromWordStart(body, '(?![a-z0-9])'), parts: [] }
  }
  const anywhere = (part: string) => new RegExp(`()${spaced(part, BREAK)}`, 'iu')
  const words =
    'Segmenter' in Intl
      ? [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].map(
          ({ segment }) => segment,
        )
      : []
  const splits = words.length > 1 && words.every((word) => word.length > 1)
  return { whole: anywhere(text), alone: /(?:)/, parts: splits ? words.map(anywhere) : [] }
}

function toQuery(input: string): Query {
  const text = fold(input)
  const words = text.split(' ').filter(Boolean)
  return {
    text,
    terms: words.map(toTerm),
    phrase:
      words.length > 1 && !CHINESE.test(text)
        ? fromWordStart(spaced(words.join(''), BREAK))
        : undefined,
  }
}

const hasTerm = (value: string, { whole, parts }: Term) =>
  whole.test(value) || (parts.length > 0 && parts.every((part) => part.test(value)))

const has = (value: string, { terms, phrase }: Query) =>
  !!phrase?.test(value) || (terms.length > 0 && terms.every((term) => hasTerm(value, term)))

function spanOf(value: string, pattern: RegExp): Span[] {
  const found = pattern.exec(value)
  if (!found) return []
  return [{ start: found.index + (found[1]?.length ?? 0), end: found.index + found[0].length }]
}

function spans(value: string, { terms, phrase }: Query): Span[] {
  const together = phrase ? spanOf(value, phrase) : []
  if (together.length) return together
  return terms
    .flatMap(({ whole, parts }) => {
      const found = spanOf(value, whole)
      return found.length ? found : parts.flatMap((part) => spanOf(value, part))
    })
    .sort((a, b) => a.start - b.start)
}

function mark(value: string, query: Query): Piece[] {
  const pieces: Piece[] = []
  let at = 0
  for (const { start, end } of spans(value, query)) {
    if (start < at) continue
    pieces.push({ text: value.slice(at, start), hit: false })
    pieces.push({ text: value.slice(start, end), hit: true })
    at = end
  }
  return [...pieces, { text: value.slice(at), hit: false }].filter((piece) => piece.text)
}

function excerpt(value: string, found: Span, locale: Locale): string {
  const [before, after] = locale === 'cn' ? [14, 22] : [30, 56]
  let from = Math.max(0, found.start - before)
  let to = Math.min(value.length, found.end + after)
  if (locale === 'en') {
    if (from > 0) from = Math.min(found.start, value.indexOf(' ', from) + 1)
    if (to < value.length) to = Math.max(found.end, value.lastIndexOf(' ', to))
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

const NO_QUERY = toQuery('')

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
  const names = `${project.title}\n${project.other}`
  const label = `${names}\n${project.line}\n${project.otherPlace}`
  if (!has([label, ...project.awards, project.text].join('\n'), query)) return undefined
  const partial = !query.terms.every((term) => term.alone.test(label))
  const first = query.text.split(' ', 1).join('')
  if (has(names, query)) {
    const starts = [project.title, project.other].some((name) => fold(name).startsWith(first))
    return { partial, rank: starts ? 1 : 2, row: projectRow(project, query) }
  }
  if (has(label, query)) return { partial, rank: 3, row: projectRow(project, query) }

  const rest = { ...query, terms: query.terms.filter((term) => !hasTerm(label, term)) }
  const award =
    project.awards.find((line) => has(line, rest)) ??
    project.awards.find((line) => rest.terms.some((term) => hasTerm(line, term)))
  if (award) return { partial, rank: 3, row: projectRow(project, query, award) }
  const [found] = spans(project.text, rest)
  const reason = found && excerpt(project.text, found, locale)
  return { partial, rank: 4, row: projectRow(project, query, reason) }
}

const longWords = (text: string) => text.split(/[^a-z]+/).filter((word) => word.length > 3)

function closeMatches(index: SearchIndex, query: Query): Row[] {
  const typed = longWords(query.text)
  if (!typed.length) return []
  return index.projects
    .map((project) => {
      const words = longWords(
        fold(`${project.title} ${project.other} ${project.place} ${project.otherPlace}`),
      )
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
    .sort((a, b) => Number(a.partial) - Number(b.partial) || a.rank - b.rank)
    .map((match) => match.row)

  const news: Row[] = index.news
    .filter((item) => has(`${item.title}\n${item.text}`, query))
    .map((item) => ({
      kind: 'news',
      slug: item.slug,
      name: mark(item.title, query),
      meta: [{ text: newsDate(item.date, index.locale), hit: false }],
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

export interface Preview {
  key: string
  kind: 'featured' | 'result'
  to: string
  title: string
  line: string
  image: Image
}

export interface SearchView {
  groups: SearchGroup[]
  note: string | undefined
  count: string | undefined
  browse: BrowseItem[]
  previews: Preview[]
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
  return { groups, note, count, browse, previews: previews(index, found, words) }
}

function previews(index: SearchIndex, found: Found, words: Words): Preview[] {
  const preview = (project: ProjectEntry, kind: Preview['kind']): Preview => ({
    key: `${kind === 'featured' ? 'featured' : 'project'}:${project.slug}`,
    kind,
    to: words.link({ path: `/projects/${project.slug}` }),
    title: project.title,
    line: project.line,
    image: project.cover,
  })
  const bySlug = new Map(index.projects.map((project) => [project.slug, project]))
  const results = found.groups
    .flatMap((group) => group.rows)
    .flatMap((row) => (row.kind === 'project' ? (bySlug.get(row.slug) ?? []) : []))
    .map((project) => preview(project, 'result'))
  if (results.length) return results
  const [first] = index.projects
  return first ? [preview(first, 'featured')] : []
}

export const previewFor = (list: Preview[], key: string | undefined): Preview | undefined =>
  list.find((item) => item.key === key) ?? list[0]
