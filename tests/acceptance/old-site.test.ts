import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { awards, news, project } from '../../shared/schema/content.ts'
import { merge } from '../../scripts/migrate/merge.ts'
import {
  matches as matchesSchema,
  pages,
  readJson,
  translations,
} from '../../scripts/migrate/schema.ts'
import { readSources } from '../../scripts/migrate/sources.ts'
import { balances, compareWithOldSite, type NewContent } from './old-site.ts'

const FIXTURE = 'tests/fixtures/migrate'
const sources = readSources(join(FIXTURE, 'source'))
const matches = readJson(join(FIXTURE, 'matches.json'), matchesSchema)
const { files } = merge(
  sources,
  matches,
  readJson(join(FIXTURE, 'pages.json'), pages),
  readJson('scripts/migrate/translations.json', translations),
)
const folder = (name: string) =>
  Object.entries(files)
    .filter(([path]) => path.startsWith(`${name}/`))
    .map(([, text]) => JSON.parse(text) as unknown)
const now: NewContent = {
  projects: folder('projects').map((item) => project.parse(item)),
  news: folder('news').map((item) => news.parse(item)),
  awards: awards.parse(JSON.parse(files['awards.json'] ?? '')).awards,
}

describe('the new site against the old English site', () => {
  it('T015-5 old items plus additions minus listed removals equal the new items', () => {
    const withoutSilkRoad = {
      ...now,
      projects: now.projects.filter((item) => item.slug !== 'silk-road-street'),
    }
    const listed = {
      ...matches,
      excluded: [
        ...matches.excluded,
        { kind: 'project' as const, ref: 'v1:silk-road-street', reason: 'left out' },
      ],
    }

    expect(balances(compareWithOldSite(sources.v1, matches, now), now)).toBe(true)
    expect(
      balances(compareWithOldSite(sources.v1, matches, withoutSilkRoad), withoutSilkRoad),
    ).toBe(false)
    const comparison = compareWithOldSite(sources.v1, listed, withoutSilkRoad)
    expect(balances(comparison, withoutSilkRoad)).toBe(true)
    expect(comparison.added).toContainEqual({ kind: 'project', slug: 'mantingfang-inn' })
    expect(comparison.added).toContainEqual({ kind: 'news', slug: 'bodu-new-vision-part-1' })
  })

  it('T015-6 lists every translated field with its direction', () => {
    const { translated } = compareWithOldSite(sources.v1, matches, now)
    const fields = [...now.projects, ...now.news].flatMap((item) =>
      item.machineTranslated.map((field) => `${item.slug} ${field}`),
    )

    expect(fields.length).toBeGreaterThan(0)
    expect(translated.map(({ slug, field }) => `${slug} ${field}`)).toEqual(fields)
    expect(
      translated.every(({ field, direction }) =>
        direction.startsWith(field.endsWith('.en') ? 'cn' : 'en'),
      ),
    ).toBe(true)
  })
})
