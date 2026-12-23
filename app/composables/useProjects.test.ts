import { describe, expect, it, vi } from 'vitest'
import { project as projectRule } from '../../shared/schema/content'
import han from '../../tests/fixtures/content/projects/han-culture-museum.json'
import {
  arrivedFrom,
  chosenCategory,
  inCategory,
  neighbours,
  orderProjects,
  pagerNeighbours,
  projectAwards,
  projectIndex,
  projectPage,
  gridOrder,
  summary,
  chineseToCome,
  plainClick,
  returnsByHistory,
  shownCategories,
  categoryButtonName,
  tileEdges,
  tilePlace,
  tileSizes,
  tileTitle,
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

describe('pager and back link', () => {
  const base = projectRule.parse(han)
  const list = [
    { ...base, slug: 'a', category: 'arts' },
    { ...base, slug: 'b', category: 'hospitality' },
    { ...base, slug: 'c', category: 'arts' },
    { ...base, slug: 'd', category: 'arts' },
  ]

  it('stays inside the remembered category only when you came from Projects', () => {
    const page = projectPage(list, categories, undefined, 'c')
    if (!page) throw new Error('no page')
    const near = (origin: 'projects' | 'awards', remembered: string | null) => {
      const found = pagerNeighbours(page, origin, remembered)
      return [found.previous?.slug, found.next?.slug]
    }
    expect(near('projects', 'arts')).toEqual(['a', 'd'])
    expect(near('projects', null)).toEqual(['b', 'd'])
    expect(near('projects', 'hospitality')).toEqual(['b', 'd'])
    expect(near('awards', 'arts')).toEqual(['b', 'd'])
  })

  it('knows you came from Awards, and keeps that while you step between projects', () => {
    expect(arrivedFrom('/awards', 'projects')).toBe('awards')
    expect(arrivedFrom('/cn/awards?x=1', 'projects')).toBe('awards')
    expect(arrivedFrom('/projects/b', 'awards')).toBe('awards')
    expect(arrivedFrom('/projects?category=arts', 'awards')).toBe('projects')
    expect(arrivedFrom(null, 'awards')).toBe('projects')
  })

  it('goes back through history only when the page before is the list the link names', () => {
    expect(returnsByHistory('/awards', 'awards')).toBe(true)
    expect(returnsByHistory('/cn/projects?category=arts', 'projects')).toBe(true)
    expect(returnsByHistory('/projects/b', 'projects')).toBe(false)
    expect(returnsByHistory('/awards', 'projects')).toBe(false)
    expect(returnsByHistory(null, 'awards')).toBe(false)
  })

  it('marks Chinese text as to come only when the English exists', () => {
    expect(chineseToCome({ en: 'Text', cn: '' }, 'cn')).toBe(true)
    expect(chineseToCome({ en: 'Text', cn: '' }, 'en')).toBe(false)
    expect(chineseToCome({ en: '', cn: '' }, 'cn')).toBe(false)
    expect(chineseToCome({ en: 'Text', cn: '中文' }, 'cn')).toBe(false)
  })

  it('leaves clicks that open a new tab or window to the browser', () => {
    const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }
    expect(plainClick(click)).toBe(true)
    expect(plainClick({ ...click, metaKey: true })).toBe(false)
    expect(plainClick({ ...click, ctrlKey: true })).toBe(false)
    expect(plainClick({ ...click, shiftKey: true })).toBe(false)
    expect(plainClick({ ...click, button: 1 })).toBe(false)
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

  describe('grid order', () => {
    const tiles = (rendered: string[], category = 'arts') =>
      'abcdefghij'.split('').map((slug) => ({ slug, category, rendering: rendered.includes(slug) }))

    it('keeps a rendering off a large tile by swapping it with the first small photo from four tiles before it', () => {
      expect(slugs(gridOrder(tiles(['f']), null))).toEqual('afcdebghij'.split(''))
      expect(slugs(gridOrder(tiles(['a', 'b']), null))).toEqual('cbadefghij'.split(''))
      expect(slugs(gridOrder(tiles(['c']), null))).toEqual('abcdefghij'.split(''))
    })

    it('arranges a category on its own', () => {
      const list = [...tiles(['a']), project('other', 2020, 'hospitality')]
      expect(slugs(gridOrder(list, 'arts'))).toEqual('bacdefghij'.split(''))
    })

    it('still knows a rendering once the project is summarised for the list', () => {
      const base = projectRule.parse(han)
      const list = tiles(['a']).map((tile) => summary({ ...base, ...tile }))
      expect(slugs(gridOrder(list, null)).slice(0, 2)).toEqual(['b', 'a'])
    })
  })

  it('marks the tiles that touch the left edge of the screen', () => {
    const left = (count: number) => tileEdges(count).flatMap((edge, i) => (edge ? [i] : []))
    expect(left(10)).toEqual([0, 6, 8])
    expect(left(13)).toEqual([0, 6, 8, 10])
    expect(left(21)).toEqual([0, 6, 8, 10, 16, 18, 20])
  })
})

describe('tile labels', () => {
  it('keeps a closing numeral with the word before it', () => {
    expect(tileTitle('Huishan Ancient Town Phase II', 'en')).toBe(
      'Huishan Ancient Town Phase\u00a0II',
    )
    expect(tileTitle('Hall 3', 'en')).toBe('Hall\u00a03')
    expect(tileTitle('Village Inn', 'en')).toBe('Village Inn')
  })

  it('keeps each Chinese word, and a short bracketed name, on one line', () => {
    expect(tileTitle('厦门屿见时光', 'cn').replaceAll('\u2060', '')).toBe('厦门屿见时光')
    expect(tileTitle('厦门屿见时光', 'cn')).toContain('厦\u2060门')
    expect(tileTitle('《山水》展厅', 'cn')).toContain('《\u2060山\u2060水\u2060》')
  })

  it('leaves a Chinese title as written in a browser without word breaking', () => {
    vi.stubGlobal('Intl', Object.assign(Object.create(Intl) as object, { Segmenter: undefined }))
    try {
      expect(tileTitle('厦门屿见时光', 'cn')).toBe('厦门屿见时光')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('joins place and year with a dot that stays with the place', () => {
    expect(tilePlace(['Wuxi, China', 2025])).toBe('Wuxi, China\u00a0· 2025')
    expect(tilePlace(['Wuxi, China', undefined])).toBe('Wuxi, China')
  })
})

describe('category button', () => {
  it('names the open category after the label, with each language’s colon', () => {
    expect(categoryButtonName('Category', 'All', 'en')).toBe('Category: All')
    expect(categoryButtonName('类别', '全部', 'cn')).toBe('类别：全部')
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
        result: 'shortlisted' as const,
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

  it('lists the project’s awards newest first, naming the body unless the award already does, and marks a shortlisting', () => {
    expect(projectAwards(awards, 'p', 'en')).toEqual([
      { id: 'two', name: 'IES Award', note: '2020', shortlisted: false },
      { id: 'one', name: 'First Prize', note: 'CIES · 2019', shortlisted: true },
    ])
    expect(projectAwards(awards, 'q', 'en')).toEqual([])
  })

  it('shows only the year, with its unit, in Chinese', () => {
    expect(projectAwards(awards, 'p', 'cn').map((line) => line.note)).toEqual(['2020年', '2019年'])
  })

  it('T009-6 shows an award shared by two projects on both their pages', () => {
    const shared = {
      ...awards,
      awards: [{ ...awards.awards[1], id: 'shared', projects: ['p', 'q'] }],
    }
    expect(projectAwards(shared, 'p', 'en').map((line) => line.id)).toEqual(['shared'])
    expect(projectAwards(shared, 'q', 'en').map((line) => line.id)).toEqual(['shared'])
  })

  it('takes the Chinese prize from the award’s own sentence, with a year only where the sentence has one', () => {
    const cited = {
      ...awards,
      awards: [
        { ...awards.awards[1], id: 'won', citation: { cn: '燕集里荣获IES奖特别之光' } },
        {
          ...awards.awards[0],
          id: 'two-lines',
          citation: { cn: '2021年宾舍获得二等奖\n2021年宾舍获得银奖' },
        },
        { ...awards.awards[0], id: 'listed', citation: { cn: '拈花仓入围2019年[d]arc短名单' } },
      ],
    }
    expect(
      projectAwards(cited, 'p', 'cn').map(({ name, note, shortlisted }) => [
        name,
        note,
        shortlisted,
      ]),
    ).toEqual([
      ['二等奖', '2021年', false],
      ['银奖', '2021年', false],
      ['入围2019年[d]arc短名单', '2019年', false],
      ['IES奖特别之光', '', false],
    ])
    expect(projectAwards(cited, 'p', 'en').map(({ name }) => name)).toEqual([
      'IES Award',
      'First Prize',
      'First Prize',
    ])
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
