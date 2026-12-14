import { describe, expect, it } from 'vitest'
import type { Awards } from '../../shared/schema/content'
import { awardYears, type AwardProject } from './useAwards'

const photo = (id: string) => ({ id, width: 2400, height: 1600 })
const text = (en: string) => ({ en, cn: `${en} 中` })
const project = (slug: string): AwardProject => ({
  slug,
  title: text(slug),
  cover: photo(`${slug}-cover`),
})
const projects = [project('fangxia'), project('nianhuacang')]

const content: Awards = {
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
  it('groups by year, newest first, one entry per project in hand order', () => {
    expect(outline('cn')).toEqual([
      { year: 2023, entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023, cies-2023'] },
      { year: 2022, entries: ['fangxia: darc-2022'] },
      { year: 2014, entries: ['-: cies-2014', '-: ies-2014'] },
    ])
  })

  it('T009-6 shows an award on two projects under each of them', () => {
    const [latest] = awardYears(content, projects, 'cn')
    expect(latest!.entries.map((entry) => entry.project?.slug)).toEqual(['nianhuacang', 'fangxia'])
  })

  it('T009-4 T009-7 English keeps international awards with a visible project; Chinese keeps all', () => {
    expect(outline('en')).toEqual([
      { year: 2023, entries: ['nianhuacang: ies-2023', 'fangxia: ies-2023'] },
      { year: 2022, entries: ['fangxia: darc-2022'] },
    ])
  })

  it('T009-7 uses the award photo, else the project cover; an award with no project has none', () => {
    const years = awardYears(content, projects, 'cn')
    expect(years[0]!.entries.map((entry) => entry.project?.image.id)).toEqual([
      'certificate',
      'certificate',
    ])
    expect(years[1]!.entries[0]!.project?.image.id).toBe('fangxia-cover')
    expect(years[2]!.entries[0]).toMatchObject({ project: undefined, title: text('CIES') })
  })

  it('T009-5 keeps whether each award was won or shortlisted, and names each body once', () => {
    const fangxia = awardYears(content, projects, 'cn')[0]!.entries[1]!
    expect(fangxia.bodies).toEqual([text('IES'), text('CIES')])
    const darc = awardYears(content, projects, 'cn')[1]!.entries[0]!
    expect(darc.lines).toEqual([
      { id: 'darc-2022', name: text('High Budget Places'), result: 'shortlisted' },
    ])
  })
})
