import type { Awards, Image, Project, Text } from '~~/shared/schema/content'
import type { Public } from './usePublicContent'
import type { Locale } from '~~/shared/schema/locales'

type Award = Public<Awards>['awards'][number]

export type AwardProject = Pick<Project, 'slug' | 'title' | 'cover'>

export interface AwardPrize {
  id: string
  name: Text
  result: Award['result']
}

export interface AwardEntry {
  key: string
  title: Text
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

const line = ({ id, name, result }: Award): AwardPrize => ({ id, name, result })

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
    const linked = award.projects.flatMap((slug) => shown.get(slug) ?? [])
    if (locale === 'en' && (!body.international || linked.length === 0)) continue
    const entries = years.get(award.year) ?? new Map<string, AwardEntry>()
    years.set(award.year, entries)

    if (linked.length === 0) {
      entries.set(`award:${award.id}`, {
        key: award.id,
        title: body.name,
        project: undefined,
        lines: [line(award)],
        bodies: [],
      })
      continue
    }
    for (const project of linked) {
      const entry = entries.get(project.slug)
      if (!entry) {
        entries.set(project.slug, {
          key: project.slug,
          title: project.title,
          project: { slug: project.slug, image: award.image ?? project.cover },
          lines: [line(award)],
          bodies: [body.name],
        })
        continue
      }
      entry.lines.push(line(award))
      if (!entry.bodies.includes(body.name)) entry.bodies.push(body.name)
    }
  }

  return [...years]
    .toSorted(([a], [b]) => b - a)
    .map(([year, entries]) => ({ year, entries: [...entries.values()] }))
}

export function firstScreenPhotos(years: AwardYear[], count: number): Set<AwardEntry> {
  const photos = years.flatMap(({ entries }) => entries.filter((entry) => entry.project))
  return new Set(photos.slice(0, count))
}
