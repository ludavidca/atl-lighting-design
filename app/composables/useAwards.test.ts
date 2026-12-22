import { describe, expect, it } from 'vitest'
import type { Awards } from '~~/shared/schema/content'
import type { Public } from './usePublicContent'
import { awardYears, firstScreenPhotos, type AwardEntry, type AwardProject } from './useAwards'

const photo = (id: string) => ({ id, width: 2400, height: 1600 })
const text = (en: string) => ({ en, cn: `${en} 中` })
const project = (slug: string): AwardProject => ({
  slug,
  title: text(slug),
  cover: photo(`${slug}-cover`),
})
const projects = [project('fangxia'), project('nianhuacang')]

const content: Public<Awards> = {
  bodies: [
    { id: 'ies', name: text('IES'), international: true },
    { id: 'darc', name: text('[d]arc'), international: true },
    { id: 'cies', name: text('CIES'), international: false },
  ],
  awards: [
    {
      id: 'ies-2023',
      year: 2023,
      name: text('Interior'),
      body: 'ies',
      result: 'won',
      projects: ['nianhuacang', 'fangxia'],
      image: photo('certificate'),
    },
    {
      id: 'darc-2022',
      year: 2022,
      name: text('High Budget Places'),
      body: 'darc',
      result: 'shortlisted',
      projects: ['fangxia'],
    },
    {
      id: 'ies-2023-merit',
      year: 2023,
      name: text('Merit'),
      body: 'ies',
      result: 'won',
      projects: ['fangxia'],
    },
    {
      id: 'cies-2023',
      year: 2023,
      name: text('Second Prize'),
      body: 'cies',
      result: 'won',
      projects: ['fangxia'],
    },
    {
      id: 'cies-2014',
      year: 2014,
      name: text('First Prize'),
      body: 'cies',
      result: 'won',
      projects: [],
    },
    {
      id: 'ies-2014',
      year: 2014,
      name: text('Merit'),
      body: 'ies',
      result: 'won',
      projects: ['hidden-project'],
    },
  ],
}

const outline = (locale: 'en' | 'cn') =>
  awardYears(content, projects, locale).map(({ year, entries }) => ({
    year,
    entries: entries.map(
      (entry) => `${entry.project?.slug ?? '-'}: ${entry.lines.map((line) => line.id).join(', ')}`,
    ),
  }))

describe('awards', () => {
  it('T009-6 groups by year, newest first, one entry per project in hand order; a two-project award shows under each', () => {
    expect(outline('cn')).toEqual([
      {
        year: 2023,
        entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023, ies-2023-merit, cies-2023'],
      },
      { year: 2022, entries: ['fangxia: darc-2022'] },
      { year: 2014, entries: ['-: cies-2014', '-: ies-2014'] },
    ])
  })

  it('T009-4 T009-7 English keeps international awards with a visible project; Chinese keeps all', () => {
    expect(outline('en')).toEqual([
      { year: 2023, entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023, ies-2023-merit'] },
      { year: 2022, entries: ['fangxia: darc-2022'] },
    ])
  })

  it('T009-5 T009-7 keeps won or shortlisted, names each body once, and picks the award photo, else the cover', () => {
    expect(awardYears(content, projects, 'cn')).toMatchObject([
      {
        entries: [
          { project: { image: { id: 'certificate' } } },
          { project: { image: { id: 'certificate' } }, bodies: [text('IES'), text('CIES')] },
        ],
      },
      {
        entries: [
          {
            project: { image: { id: 'fangxia-cover' } },
            lines: [{ id: 'darc-2022', name: text('High Budget Places'), result: 'shortlisted' }],
          },
        ],
      },
      { entries: [{ project: undefined, title: text('CIES'), bodies: [] }, {}] },
    ])
  })

  it('marks only the first photos as first-screen, passing over entries without one', () => {
    const entry = (key: string, image: boolean): AwardEntry => ({
      key,
      title: text(key),
      project: image ? { slug: key, image: photo(key) } : undefined,
      lines: [],
      bodies: [],
    })
    const years = [
      { year: 2023, entries: [entry('text-only', false), entry('a', true)] },
      { year: 2022, entries: [entry('b', true), entry('c', true)] },
    ]
    expect([...firstScreenPhotos(years, 2)].map(({ key }) => key)).toEqual(['a', 'b'])
  })
})
