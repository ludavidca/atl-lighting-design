import type { Awards, Categories, Image, Order, Project } from '../../shared/schema/content'
import type { Locale } from '../../shared/schema/locales'

export type ProjectSummary = Pick<
  Project,
  'slug' | 'category' | 'year' | 'title' | 'location' | 'cover'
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

export function projectAwards(awards: Awards, slug: string, locale: Locale): AwardLine[] {
  return awards.awards
    .filter((award) => award.projects.includes(slug))
    .sort((a, b) => b.year - a.year)
    .map((award) => {
      const name = award.name[locale]
      const body = awards.bodies.find((item) => item.id === award.body)?.name[locale]
      const year = String(award.year)
      return {
        id: award.id,
        name,
        note: body && !name.includes(body) ? `${body} · ${year}` : year,
      }
    })
}
