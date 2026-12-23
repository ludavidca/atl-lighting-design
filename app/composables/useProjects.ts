import type { Awards, Categories, Image, Order, Project } from '../../shared/schema/content'
import { LOCALES, type Locale } from '../../shared/schema/locales'
import type { Public } from './usePublicContent'

export type ProjectSummary = Pick<
  Project,
  'slug' | 'category' | 'year' | 'title' | 'location' | 'cover' | 'rendering'
>

export type TileSize = 'big' | 'big-right' | 'small' | 'wide' | 'full'

export interface Neighbours<T> {
  previous: T
  next: T
}

export interface Tile {
  slug: string
  to: string
  title: string
  place: string
  cover: Image
}

export interface FilterItem {
  id: string | null
  name: string
  to: string
  current: boolean
}

export interface PagerLink {
  to: string
  title: string
  cover: Image
  label: string
}

export interface AwardLine {
  id: string
  name: string
  note: string
  shortlisted: boolean
}

export type Origin = 'projects' | 'awards'

export interface ProjectPage<P> {
  project: P
  previous: ProjectSummary | undefined
  next: ProjectSummary | undefined
  sameCategory: Neighbours<ProjectSummary> | undefined
  category: Categories[number]['name'] | undefined
  awards: Record<Locale, AwardLine[]>
}

export const FIRST_SCREEN = 5

const HALF = '(max-width: 760px) 100vw, 50vw'
export const TILE_SIZES: Record<TileSize, string> = {
  big: HALF,
  'big-right': HALF,
  wide: HALF,
  full: '100vw',
  small: '(max-width: 760px) 50vw, 25vw',
}

const NO_YEAR = 'none'
const GROUP = 5
const TAILS: TileSize[][] = [
  [],
  ['full'],
  ['big', 'big'],
  ['big', 'wide', 'wide'],
  ['big', 'wide', 'small', 'small'],
]

export function orderProjects<T extends Pick<Project, 'slug' | 'year'>>(
  projects: T[],
  order: Order,
): T[] {
  const rank = (project: T) =>
    order[project.year === undefined ? NO_YEAR : String(project.year)]?.indexOf(project.slug) ?? -1
  return [...projects].sort(
    (a, b) => (b.year ?? 0) - (a.year ?? 0) || rank(a) - rank(b) || a.slug.localeCompare(b.slug),
  )
}

export function shownCategories(
  categories: Categories,
  projects: Pick<Project, 'category'>[],
): Categories {
  const used = new Set(projects.map((project) => project.category))
  return categories.filter((category) => used.has(category.id))
}

export function chosenCategory(value: unknown, shown: Categories): string | null {
  return shown.find((category) => category.id === value)?.id ?? null
}

export function inCategory<T extends Pick<Project, 'category'>>(
  projects: T[],
  category: string | null,
): T[] {
  return category ? projects.filter((project) => project.category === category) : projects
}

export function neighbours<T extends { slug: string }>(
  list: T[],
  slug: string,
): Neighbours<T> | undefined {
  const at = list.findIndex((item) => item.slug === slug)
  const previous = list.at(at - 1)
  const next = list.at((at + 1) % list.length)
  return at === -1 || list.length < 2 || !previous || !next ? undefined : { previous, next }
}

export function tileSizes(count: number): TileSize[] {
  const whole = count - (count % GROUP)
  const groups = Array.from({ length: whole }, (_, i): TileSize => {
    if (i % GROUP) return 'small'
    return i % (GROUP * 2) ? 'big-right' : 'big'
  })
  return [...groups, ...(TAILS[count % GROUP] ?? [])]
}

function renderingsSmall<T extends Pick<Project, 'rendering'>>(list: T[]): T[] {
  const sizes = tileSizes(list.length)
  const placed = [...list]
  list.forEach((item) => {
    const at = placed.indexOf(item)
    if (!item.rendering || sizes[at] === 'small' || sizes[at] === 'wide') return
    const swap = sizes.findIndex(
      (size, i) => size === 'small' && i > at - GROUP && !placed[i]?.rendering,
    )
    const other = placed[swap]
    if (!other) return
    placed[at] = other
    placed[swap] = item
  })
  return placed
}

export function gridOrder<T extends Pick<Project, 'category' | 'rendering'>>(
  projects: T[],
  category: string | null,
): T[] {
  return renderingsSmall(inCategory(projects, category))
}

export const prizeText = (
  { name, shortlisted }: { name: string; shortlisted: boolean },
  wrap: (name: string) => string,
) => (shortlisted ? wrap(name) : name)

const LEFT_IN_PAIR = [0, 6, 8]

export function tileEdges(count: number): boolean[] {
  const whole = count - (count % GROUP)
  return Array.from({ length: count }, (_, i) =>
    i < whole ? LEFT_IN_PAIR.includes(i % (GROUP * 2)) : i === whole,
  )
}

const NUMERAL = / (I{1,3}|IV|V|\d)$/
const BRACKETED = /(《[^》]{1,8}》|『[^』]{1,8}』|“[^”]{1,8}”)/
const JOINER = '\u2060'

export function joinWords(text: string): string {
  if (typeof Intl.Segmenter !== 'function') return text
  const letters = new Intl.Segmenter('zh', { granularity: 'grapheme' })
  const words = new Intl.Segmenter('zh', { granularity: 'word' })
  const glue = (word: string) =>
    Array.from(letters.segment(word), (letter) => letter.segment).join(JOINER)
  return text
    .split(BRACKETED)
    .map((part, i) =>
      i % 2
        ? glue(part)
        : [...words.segment(part)]
            .map((word) => (word.isWordLike ? glue(word.segment) : word.segment))
            .join(''),
    )
    .join('')
}

export function tileTitle(title: string, locale: Locale): string {
  const kept = title.replace(NUMERAL, '\u00a0$1')
  return locale === 'cn' ? joinWords(kept) : kept
}

export function tilePlace(parts: (string | number | undefined)[]): string {
  return parts.filter(Boolean).join('\u00a0· ')
}

export function categoryButtonName(label: string, current: string, locale: Locale): string {
  return `${label}${locale === 'cn' ? '：' : ': '}${current}`
}

type ProjectAward = Public<Awards>['awards'][number]

const SENTENCE_YEAR = /(?:19|20)\d\d/
const SENTENCE_PRIZE = /(?:荣获|获得)(.+)$/
const SENTENCE_SHORTLIST = /(入围.+)$/

function citedLines(award: ProjectAward, citation: string) {
  return citation
    .split('\n')
    .filter((line) => line.trim())
    .map((line, n) => {
      const year = Number(SENTENCE_YEAR.exec(line)?.[0] ?? award.year)
      const prize = (SENTENCE_PRIZE.exec(line) ?? SENTENCE_SHORTLIST.exec(line))?.[1]?.trim()
      return {
        year,
        line: {
          id: `${award.id}:${String(n)}`,
          name: prize ?? line,
          note: `${String(year)}年`,
          shortlisted: false,
        },
      }
    })
}

export function projectAwards(awards: Public<Awards>, slug: string, locale: Locale): AwardLine[] {
  return awards.awards
    .filter((award) => award.projects.includes(slug))
    .flatMap((award) => {
      const citation = locale === 'cn' ? award.citation?.cn : undefined
      if (citation) return citedLines(award, citation)
      const name = award.name[locale]
      const body = awards.bodies.find((item) => item.id === award.body)?.name[locale]
      const year = locale === 'cn' ? `${String(award.year)}年` : String(award.year)
      return {
        year: award.year,
        line: {
          id: award.id,
          name,
          note: locale === 'en' && body && !name.includes(body) ? `${body} · ${year}` : year,
          shortlisted: award.result === 'shortlisted',
        },
      }
    })
    .sort((a, b) => b.year - a.year)
    .map(({ line }) => line)
}

export function projectIndex<P extends Pick<Project, 'slug' | 'year' | 'category'>>(
  projects: P[],
  categories: Categories | undefined,
  order: Order | undefined,
) {
  const ordered = orderProjects(projects, order ?? {})
  return { ordered, categories: shownCategories(categories ?? [], ordered) }
}

export function summary({
  slug,
  category,
  year,
  title,
  location,
  cover,
  rendering,
}: ProjectSummary) {
  return { slug, category, year, title, location, cover, rendering }
}

export function projectPage<P extends ProjectSummary>(
  ordered: P[],
  categories: Categories,
  awards: Public<Awards> | undefined,
  slug: string,
): ProjectPage<P> | null {
  const project = ordered.find((item) => item.slug === slug)
  if (!project) return null
  const list = ordered.map(summary)
  const near = neighbours(list, slug)
  return {
    project,
    previous: near?.previous,
    next: near?.next,
    sameCategory: neighbours(inCategory(list, project.category), slug),
    category: categories.find((item) => item.id === project.category)?.name,
    awards: Object.fromEntries(
      LOCALES.map((locale) => [locale, awards ? projectAwards(awards, slug, locale) : []]),
    ) as Record<Locale, AwardLine[]>,
  }
}

export function arrivedFrom(back: unknown, before: Origin): Origin {
  const path = typeof back === 'string' ? back.split(/[?#]/)[0] : undefined
  if (path?.match(/\/awards\/?$/)) return 'awards'
  if (path?.match(/\/projects\/[^/]+\/?$/)) return before
  return 'projects'
}

export function chineseToCome(description: Project['description'], locale: Locale): boolean {
  return locale === 'cn' && !description?.cn.trim() && !!description?.en.trim()
}

export const plainClick = (event: {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

export function returnsByHistory(back: unknown, origin: Origin): boolean {
  const path = typeof back === 'string' ? back.split(/[?#]/)[0] : undefined
  return !!path && new RegExp(`/${origin}/?$`).test(path)
}

export function pagerNeighbours(
  page: Pick<
    ProjectPage<Pick<Project, 'category'>>,
    'project' | 'previous' | 'next' | 'sameCategory'
  >,
  origin: Origin,
  remembered: string | null,
): Partial<Neighbours<ProjectSummary>> {
  const within = origin === 'projects' && remembered === page.project.category
  return within ? (page.sameCategory ?? {}) : { previous: page.previous, next: page.next }
}
