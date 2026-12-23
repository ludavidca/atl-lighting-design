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

const won = (id: string, body: string, projects: string[]) => ({
  id,
  year: 2023,
  name: text('Merit'),
  body,
  result: 'won' as const,
  projects,
})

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
  it('T009-6 groups by year, newest first, one entry per project in hand order; a two-project award shows once, under its first project', () => {
    expect(outline('cn')).toEqual([
      {
        year: 2023,
        entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023-merit, cies-2023'],
      },
      { year: 2022, entries: ['fangxia: darc-2022'] },
      { year: 2014, entries: ['-: cies-2014', '-: ies-2014'] },
    ])
  })

  it('T009-4 T009-7 English keeps international awards with a visible project; Chinese keeps all', () => {
    expect(outline('en')).toEqual([
      { year: 2023, entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023-merit'] },
      { year: 2022, entries: ['fangxia: darc-2022'] },
    ])
  })

  it('T009-5 T009-7 keeps won or shortlisted, names each body once, and picks the award photo, else the cover', () => {
    expect(awardYears(content, projects, 'cn')).toMatchObject([
      {
        entries: [
          { project: { image: { id: 'certificate' } } },
          { project: { image: { id: 'fangxia-cover' } }, bodies: [text('IES'), text('CIES')] },
        ],
      },
      {
        entries: [
          {
            project: { image: { id: 'fangxia-cover' } },
            lines: [{ id: 'darc-2022', name: 'High Budget Places 中', shortlisted: true }],
          },
        ],
      },
      { entries: [{ project: undefined, title: 'CIES 中', bodies: [] }, {}] },
    ])
  })

  it("heads an entry with the award's own title in that language, so one project can have two entries", () => {
    const own: Public<Awards> = {
      bodies: content.bodies,
      awards: [
        { ...won('night', 'ies', ['fangxia']), displayTitle: { en: 'Fangxia: Night', cn: '夜景' } },
        { ...won('inside', 'ies', ['fangxia']), displayTitle: { cn: '室内' } },
        { ...won('venue', 'cies', []), displayTitle: { cn: '昆山鳗鲤湖' } },
      ],
    }
    const titles = (locale: 'en' | 'cn') =>
      awardYears(own, projects, locale).flatMap(({ entries }) => entries.map((e) => e.title))
    expect(titles('cn')).toEqual(['夜景', '室内', '昆山鳗鲤湖'])
    expect(titles('en')).toEqual(['Fangxia: Night', 'fangxia'])
  })

  it('pictures an award with its photo for that language, else its own photo', () => {
    const photo = (id: string) => ({ id, width: 4, height: 3 })
    const pictured: Public<Awards> = {
      bodies: content.bodies,
      awards: [
        {
          ...won('bronze', 'ies', ['fangxia']),
          image: photo('street'),
          displayImage: { cn: photo('dusk') },
        },
      ],
    }
    const image = (locale: 'en' | 'cn') =>
      awardYears(pictured, projects, locale)[0]?.entries[0]?.project?.image.id
    expect([image('en'), image('cn')]).toEqual(['street', 'dusk'])
  })

  it("shows the award's own sentence in place of its prize, a line for each line", () => {
    const cited: Public<Awards> = {
      bodies: content.bodies,
      awards: [
        {
          ...won('darc', 'darc', ['fangxia']),
          result: 'shortlisted',
          citation: { cn: '放下客栈入围\n\n放下客栈二等奖\n' },
        },
      ],
    }
    const lines = (locale: 'en' | 'cn') =>
      awardYears(cited, projects, locale)[0]?.entries[0]?.lines.map(({ name, shortlisted }) => [
        name,
        shortlisted,
      ])
    expect(lines('cn')).toEqual([
      ['放下客栈入围', false],
      ['放下客栈二等奖', false],
    ])
    expect(lines('en')).toEqual([['Merit', true]])
  })

  it('lists a shared award under its first project that is shown', () => {
    const shared: Public<Awards> = {
      bodies: content.bodies,
      awards: [won('shared', 'ies', ['hidden-project', 'fangxia', 'nianhuacang'])],
    }
    expect(awardYears(shared, projects, 'en')[0]?.entries.map((e) => e.project?.slug)).toEqual([
      'fangxia',
    ])
  })

  it('marks only the first photos as first-screen, passing over entries without one', () => {
    const entry = (key: string, image: boolean): AwardEntry => ({
      key,
      title: key,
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
