import { describe, expect, it } from 'vitest'
import { project as projectRule } from '../../shared/schema/content'
import han from '../../tests/fixtures/content/projects/han-culture-museum.json'
import {
  chosenCategory,
  inCategory,
  neighbours,
  orderProjects,
  projectAwards,
  projectIndex,
  projectPage,
  shownCategories,
  tileSizes,
} from './useProjects'

const project = (slug: string, year?: number, category = 'hospitality') => ({
  slug,
  year,
  category,
})
const name = (en: string) => ({ en, cn: en })
const categories = [
  { id: 'arts', name: name('Arts') },
  { id: 'hospitality', name: name('Hospitality') },
  { id: 'commercial', name: name('Commercial') },
]
const slugs = (list: { slug: string }[]) => list.map((item) => item.slug)

describe('project order', () => {
  it('puts newest years first, hand order within a year, and no-year projects last', () => {
    const list = [project('old', 2019), project('none-b'), project('b', 2023), project('a', 2023)]
    const order = { '2023': ['a', 'b'], '2019': ['old'], none: ['none-b'] }
    expect(slugs(orderProjects(list, order))).toEqual(['a', 'b', 'old', 'none-b'])
  })

  it('puts a project missing from the hand order at the front of its year', () => {
    const list = [
      project('a', 2023),
      project('new', 2023),
      project('also-new', 2023),
      project('x', 2020),
    ]
    expect(slugs(orderProjects(list, { '2023': ['a'] }))).toEqual(['also-new', 'new', 'a', 'x'])
  })
})

describe('category filter', () => {
  const list = [project('a', 2023, 'arts'), project('b', 2022), project('c', 2021)]

  it('shows only categories that have a project, in their own order', () => {
    expect(shownCategories(categories, list).map((category) => category.id)).toEqual([
      'arts',
      'hospitality',
    ])
  })

  it('narrows the list to one category, or shows all', () => {
    expect(slugs(inCategory(list, 'hospitality'))).toEqual(['b', 'c'])
    expect(slugs(inCategory(list, null))).toEqual(['a', 'b', 'c'])
  })

  it('lists projects in their own order when there is no hand order or category file', () => {
    const { ordered, categories: shown } = projectIndex(
      [project('a', 2020), project('b', 2021)],
      undefined,
      undefined,
    )
    expect(slugs(ordered)).toEqual(['b', 'a'])
    expect(shown).toEqual([])
  })

  it('treats an unknown or empty category in the address as all', () => {
    const shown = shownCategories(categories, list)
    expect(chosenCategory('arts', shown)).toBe('arts')
    expect(chosenCategory('commercial', shown)).toBeNull()
    expect(chosenCategory(['arts'], shown)).toBeNull()
  })
})

describe('previous and next', () => {
  it('follow list order and wrap at the ends', () => {
    const list = [project('a'), project('b'), project('c')]
    expect(neighbours(list, 'a')).toEqual({ previous: project('c'), next: project('b') })
    expect(neighbours(list, 'b')).toEqual({ previous: project('a'), next: project('c') })
    expect(neighbours([project('a')], 'a')).toBeUndefined()
    expect(neighbours(list, 'missing')).toBeUndefined()
  })
})

describe('tile layout', () => {
  it('fills groups of five with one big tile, alternating sides, and closes the last group', () => {
    expect(tileSizes(10)).toEqual([
      'big',
      'small',
      'small',
      'small',
      'small',
      'big-right',
      'small',
      'small',
      'small',
      'small',
    ])
    expect(tileSizes(1)).toEqual(['full'])
    expect(tileSizes(8).slice(5)).toEqual(['big', 'wide', 'wide'])
  })
})

describe('awards on a project', () => {
  const awards = {
    bodies: [
      { id: 'ies', name: name('IES'), international: true },
      { id: 'cies', name: name('CIES'), international: false },
    ],
    awards: [
      {
        id: 'one',
        year: 2019,
        name: name('First Prize'),
        body: 'cies',
        result: 'won' as const,
        projects: ['p'],
      },
      {
        id: 'two',
        year: 2020,
        name: name('IES Award'),
        body: 'ies',
        result: 'won' as const,
        projects: ['p'],
      },
      {
        id: 'other',
        year: 2021,
        name: name('Other'),
        body: 'ies',
        result: 'won' as const,
        projects: [],
      },
    ],
  }

  it('lists the project’s awards newest first, naming the body unless the award already does', () => {
    expect(projectAwards(awards, 'p', 'en')).toEqual([
      { id: 'two', name: 'IES Award', note: '2020' },
      { id: 'one', name: 'First Prize', note: 'CIES · 2019' },
    ])
    expect(projectAwards(awards, 'q', 'en')).toEqual([])
  })
  it('builds a project page with its neighbours, category name and awards in both languages', () => {
    const base = projectRule.parse(han)
    const list = ['o', 'p', 'q'].map((slug) => ({ ...base, slug, category: 'arts' }))
    const page = projectPage(list, categories, awards, 'p')
    expect(page?.project.slug).toBe('p')
    expect([page?.previous?.slug, page?.next?.slug]).toEqual(['o', 'q'])
    expect(page?.category).toEqual(name('Arts'))
    expect(page?.awards.cn.map((line) => line.id)).toEqual(['two', 'one'])
    expect(projectPage(list, categories, undefined, 'q')?.awards.en).toEqual([])
    expect(projectPage(list, categories, awards, 'missing')).toBeNull()
  })
})
