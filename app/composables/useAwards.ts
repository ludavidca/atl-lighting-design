import type { Awards, Image, Project, Text } from '~~/shared/schema/content'
import type { Public } from './usePublicContent'
import type { Locale } from '~~/shared/schema/locales'

type Award = Public<Awards>['awards'][number]

export type AwardProject = Pick<Project, 'slug' | 'title' | 'cover'>

export interface AwardPrize {
  id: string
  name: string
  shortlisted: boolean
}

export interface AwardEntry {
  key: string
  title: string
  project: { slug: string; image: Image } | undefined
  lines: AwardPrize[]
  bodies: Text[]
}

export interface AwardItem {
  key: string
  title: string
  lines: string[]
  bodies: string
  to: string | undefined
  image: Image | undefined
  priority: boolean
}

export interface AwardYear {
  year: number
  entries: AwardEntry[]
}

function prizes(award: Award, locale: Locale): AwardPrize[] {
  const citation = award.citation?.[locale]
  if (!citation) {
    return [{ id: award.id, name: award.name[locale], shortlisted: award.result === 'shortlisted' }]
  }
  return citation
    .split('\n')
    .filter((line) => line.trim())
    .map((name, n) => ({ id: `${award.id}:${String(n)}`, name, shortlisted: false }))
}

export function awardYears(
  content: Public<Awards>,
  projects: AwardProject[],
  locale: Locale,
): AwardYear[] {
  const bodies = new Map(content.bodies.map((body) => [body.id, body]))
  const shown = new Map(projects.map((project) => [project.slug, project]))
  const years = new Map<number, Map<string, AwardEntry>>()

  for (const award of content.awards) {
    const body = bodies.get(award.body)
    if (!body) continue
    const project = award.projects.flatMap((slug) => shown.get(slug) ?? [])[0]
    if (locale === 'en' && (!body.international || !project)) continue
    const entries = years.get(award.year) ?? new Map<string, AwardEntry>()
    years.set(award.year, entries)
    const title = award.displayTitle?.[locale] ?? project?.title[locale] ?? body.name[locale]
    const key = project ? `${project.slug}|${title}` : `award:${award.id}`
    const entry = entries.get(key)
    if (!entry) {
      entries.set(key, {
        key,
        title,
        project: project && {
          slug: project.slug,
          image: award.displayImage?.[locale] ?? award.image ?? project.cover,
        },
        lines: prizes(award, locale),
        bodies: project ? [body.name] : [],
      })
      continue
    }
    entry.lines.push(...prizes(award, locale))
    if (!entry.bodies.includes(body.name)) entry.bodies.push(body.name)
  }

  return [...years]
    .toSorted(([a], [b]) => b - a)
    .map(([year, entries]) => ({ year, entries: [...entries.values()] }))
}

export function firstScreenPhotos(years: AwardYear[], count: number): Set<AwardEntry> {
  const photos = years.flatMap(({ entries }) => entries.filter((entry) => entry.project))
  return new Set(photos.slice(0, count))
}
