import { describe, expect, it } from 'vitest'
import { newsDate } from './useNews'
import {
  buildIndex,
  previewFor,
  rowTarget,
  search,
  searchView,
  type Piece,
  type SearchIndex,
} from './search'

const both = (en: string, cn = en) => ({ en, cn })
const cover = { id: 'p', width: 3, height: 2 }

function project(slug: string, title: string, more: Record<string, unknown> = {}) {
  return {
    slug,
    category: 'hospitality',
    year: 2020,
    title: both(title, `${title}中文`),
    location: both('Wuxi, China', '中国无锡'),
    cover,
    images: [cover],
    hidden: false,
    ...more,
  }
}

const projects = [
  project('silk-road', 'Silk Road Street', {
    category: 'arts',
    year: 2014,
    title: both('Silk Road Street', '丝路街'),
    location: both("Xi'an, China", '中国西安'),
  }),
  project('kongdong', 'Kongdong Xianju Hotel', { year: 2025 }),
  project('lingshan', 'Lingshan Brahma Palace', {
    category: 'arts',
    year: undefined,
    title: both('Lingshan Brahma Palace', '灵山梵宫'),
    description: both(
      'A palace of carved light, where pilgrims walk from the gate through lotus halls toward a great dome painted with the story of the Buddha.',
      '雕刻光影与莲花大厅。',
    ),
  }),
  project('hall', 'Lotus Hall', { year: 2018 }),
  project('palace-lotus', 'Palace by the Lotus Lake', { year: 2019 }),
]

const awards = {
  bodies: [
    { id: 'iald', name: both('IALD Awards'), international: true },
    { id: 'cies', name: both('CIES Awards', '中照奖'), international: false },
  ],
  awards: [
    {
      id: 'iald-2016',
      year: 2016,
      name: both('Award of Merit'),
      body: 'iald',
      result: 'won' as const,
      projects: ['lingshan'],
    },
    {
      id: 'cies-2012',
      year: 2012,
      name: both('Golden Lamp', '金灯奖'),
      body: 'cies',
      result: 'won' as const,
      projects: [],
    },
    {
      id: 'cies-2013',
      year: 2013,
      name: both('Silver Lamp', '银灯奖'),
      body: 'cies',
      result: 'shortlisted' as const,
      projects: [],
    },
    {
      id: 'cies-2015',
      year: 2015,
      name: both('Radiance Award'),
      body: 'cies',
      result: 'shortlisted' as const,
      projects: ['hall'],
    },
  ],
}

const news = [
  {
    slug: 'outing',
    date: '2019-09-09',
    title: both('2019 Company Outing'),
    body: [{ type: 'paragraph' as const, text: both('A day trip to the lake near Xian.') }],
  },
  {
    slug: 'fair',
    date: '2024-03-01',
    title: both('Frankfurt Lighting Fair'),
    body: [
      { type: 'image' as const, image: cover },
      { type: 'paragraph' as const, text: both('Lotus lamps on show.') },
    ],
  },
]

const categories = [
  { id: 'arts', name: both('Arts & Culture', '文化艺术') },
  { id: 'hospitality', name: both('Hospitality', '酒店餐饮') },
]

const index = (locale: 'en' | 'cn'): SearchIndex =>
  buildIndex({
    projects,
    order: {},
    categories,
    awards,
    news,
    locale,
    shortlisted: (name) => `Shortlisted, ${name}`,
  })

const text = (pieces: Piece[]) => pieces.map((piece) => piece.text).join('')
const marked = (pieces: Piece[]) => pieces.filter((piece) => piece.hit).map((piece) => piece.text)
const groups = (query: string, locale: 'en' | 'cn' = 'en') =>
  search(index(locale), query).groups.map((group) => ({
    kind: group.kind,
    names: group.rows.map((row) => text(row.name)),
  }))
const projectNames = (query: string, locale: 'en' | 'cn' = 'en') =>
  groups(query, locale).find((group) => group.kind === 'projects')?.names ?? []

describe('T011-1 what search finds', () => {
  it('finds a project by its English name, Chinese name, city and a word from its text', () => {
    expect(projectNames('silk road')).toEqual(['Silk Road Street'])
    expect(projectNames('丝路')).toEqual(['Silk Road Street'])
    expect(projectNames('丝路', 'cn')).toEqual(['丝路街'])
    expect(projectNames('Xi’an, China')).toEqual(['Silk Road Street', 'Kongdong Xianju Hotel'])
    expect(projectNames('carved')).toEqual(['Lingshan Brahma Palace'])
    expect(projectNames('雕刻', 'cn')).toEqual(['灵山梵宫'])
  })

  it('finds a project by its city in the other language, and shows the city in the page language', () => {
    for (const query of ['xian', 'Xi’an']) expect(projectNames(query, 'cn')[0]).toBe('丝路街')
    expect(projectNames('西安')).toEqual(['Silk Road Street'])
    const row = search(index('cn'), 'xian').groups[0]?.rows[0]
    expect(text(row?.meta ?? [])).toContain('中国西安')
  })

  it('finds words typed in any order, split differently or run together, but not inside other words', () => {
    expect(projectNames('palace lingshan')).toEqual(['Lingshan Brahma Palace'])
    expect(projectNames('ling shan')).toEqual(['Lingshan Brahma Palace'])
    expect(projectNames('xian street')).toEqual(['Silk Road Street'])
    expect(projectNames('西安丝路', 'cn')).toEqual(['丝路街'])
    expect(projectNames('iald 2016')).toEqual(['Lingshan Brahma Palace'])
    expect(projectNames('palace aquarium')).toEqual([])
    expect(groups('ital')).toEqual([])
    const row = search(index('en'), 'palace lingshan').groups[0]?.rows[0]
    expect(marked(row?.name ?? [])).toEqual(['Lingshan', 'Palace'])
  })

  it('shows the words around a match found in the text', () => {
    const found = search(index('en'), 'lotus halls').groups[0]?.rows[0]
    expect(text(found?.meta ?? [])).toBe(
      '…walk from the gate through lotus halls toward a great dome painted with the story of the…',
    )
  })

  it('finds a project by an award it won, and says which award', () => {
    const found = search(index('en'), 'iald').groups.find((group) => group.kind === 'projects')
    expect(found?.rows.map((row) => text(row.meta))).toEqual([
      'Award of Merit · IALD Awards · 2016',
    ])
  })

  it('says when an award was a shortlisting, not a win', () => {
    const meta = (query: string, locale: 'en' | 'cn') =>
      text(search(index(locale), query).groups[0]?.rows[0]?.meta ?? [])
    expect(meta('radiance', 'en')).toBe('Shortlisted, Radiance Award · CIES Awards · 2015')
    expect(meta('银灯', 'cn')).toBe('Shortlisted, 银灯奖 · 2013')
  })

  it('dates news as the news page does', () => {
    const date = (locale: 'en' | 'cn') =>
      text(search(index(locale), 'outing').groups[0]?.rows[0]?.meta ?? [])
    expect([date('en'), date('cn')]).toEqual([newsDate('2019-09-09', 'en'), '2019年9月9日'])
  })

  it('finds news by its text, and awards with no project only where the Awards page shows them', () => {
    expect(groups('lake')).toEqual([
      { kind: 'projects', names: ['Palace by the Lotus Lake'] },
      { kind: 'news', names: ['2019 Company Outing'] },
    ])
    expect(groups('金灯', 'cn')).toEqual([{ kind: 'awards', names: ['中照奖'] }])
    expect(groups('golden')).toEqual([])
  })
})

describe('T011-2 result order', () => {
  it('lists a matching category first, then projects by how well they match, then news newest first', () => {
    expect(groups('lotus')).toEqual([
      {
        kind: 'projects',
        names: ['Lotus Hall', 'Palace by the Lotus Lake', 'Lingshan Brahma Palace'],
      },
      { kind: 'news', names: ['Frankfurt Lighting Fair'] },
    ])
    expect(groups('hosp')[0]).toEqual({ kind: 'category', names: ['Hospitality'] })
    expect(groups('2025')).toEqual([{ kind: 'projects', names: ['Kongdong Xianju Hotel'] }])
  })

  it('ranks a name that starts with the words first, whichever language it is in', () => {
    const named = (slug: string, cn: string, year: number) =>
      project(slug, slug, { title: both(slug, cn), year })
    const found = search(
      buildIndex({
        projects: [named('inside', '无锡灵山', 2024), named('start', '灵山梵宫', 2010)],
        order: {},
        categories,
        awards,
        news,
        locale: 'en',
        shortlisted: String,
      }),
      '灵山',
    )
    expect(found.groups[0]?.rows.map((row) => text(row.name))).toEqual(['start', 'inside'])
  })

  it('keeps the projects page order among equal matches: newest year first, no year last', () => {
    expect(projectNames('wuxi')).toEqual([
      'Kongdong Xianju Hotel',
      'Palace by the Lotus Lake',
      'Lotus Hall',
      'Lingshan Brahma Palace',
    ])
  })

  it('offers close English matches only when nothing matches exactly', () => {
    const found = search(index('en'), 'Lingsan')
    expect(found.close).toBe(true)
    expect(found.groups.map((group) => group.rows.map((row) => text(row.name)))).toEqual([
      ['Lingshan Brahma Palace'],
    ])
    expect(search(index('en'), 'Lingshan').close).toBe(false)
    expect(projectNames('Lotos')).toEqual(['Palace by the Lotus Lake', 'Lotus Hall'])
    expect(search(index('en'), 'Lotsu').groups).toEqual([])
    expect(search(index('cn'), '灵三').groups).toEqual([])
    expect(projectNames('Lingsan', 'cn')).toEqual(['灵山梵宫'])
    expect(projectNames('silk stret')).toEqual(['Silk Road Street'])
    expect(projectNames('silk aquarium')).toEqual([])
  })
})

describe('T011-3 awkward searches', () => {
  it('treats an empty or punctuation-only search as no search', () => {
    expect(search(index('en'), '   ')).toEqual({ query: false, close: false, groups: [] })
    expect(search(index('en'), "'.,").query).toBe(false)
  })

  it('ignores punctuation and case, and marks what matched in the original words', () => {
    const rows = search(index('en'), 'XIAN').groups.flatMap((group) => group.rows)
    expect(rows.map((row) => text(row.name))).toEqual([
      'Silk Road Street',
      'Kongdong Xianju Hotel',
      '2019 Company Outing',
    ])
    expect(marked(rows[0]?.meta ?? [])).toEqual(["Xi'an"])
    expect(marked(rows[1]?.name ?? [])).toEqual(['Xian'])
  })

  it('finds nothing for a word that is nowhere', () => {
    expect(search(index('en'), 'aquarium')).toEqual({ query: true, close: false, groups: [] })
  })
})

describe('where a result leads', () => {
  it('opens the filtered projects page, the project, the story, or the Awards page at the year', () => {
    const rows = ['hosp', 'iald', 'outing'].flatMap((query) =>
      search(index('en'), query).groups.map((group) => group.rows[0]),
    )
    const award = search(index('cn'), '金灯').groups[0]?.rows[0]
    expect([...rows, award].map((row) => row && rowTarget(row))).toEqual([
      { path: '/projects', query: { category: 'hospitality' } },
      { path: '/projects/kongdong' },
      { path: '/projects/lingshan' },
      { path: '/news/outing' },
      { path: '/awards', hash: '#y2012' },
    ])
  })
})

describe('what the search layer shows', () => {
  const words = {
    say: (key: string, values: Record<string, string | number>) =>
      `${key}${Object.values(values).length ? ` ${Object.values(values).join(' ')}` : ''}`,
    link: (target: { path: string }) => `/cn${target.path}`,
  }
  const view = (query: string) => searchView(index('en'), query, words)

  it('offers the categories until there is something to show', () => {
    expect(view('').browse.map((item) => item.name)).toEqual(['Arts & Culture', 'Hospitality'])
    expect(view('aquarium')).toMatchObject({ note: 'search.none aquarium', groups: [] })
    expect(view('').count).toBeUndefined()
    expect(view('hosp').count).toBe('search.count 4')
    expect(view('hosp').browse).toEqual([])
  })

  it('titles each group with its count, and links every row in the page language', () => {
    expect(view(' hosp ').groups.map((group) => [group.title, group.rows[0]?.to])).toEqual([
      ['search.category', '/cn/projects'],
      ['search.projects 3', '/cn/projects/kongdong'],
    ])
    expect(view('hosp').groups[0]?.rows[0]?.meta).toEqual([{ text: 'search.seeAll 3', hit: false }])
    expect(view('Lingsan')).toMatchObject({ note: 'search.close Lingsan', browse: [] })
    expect(
      new Set(view('a').groups.flatMap((group) => group.rows.map((row) => row.key))).size,
    ).toBe(view('a').groups.flatMap((group) => group.rows).length)
  })

  it('previews the first project before anything is typed, or when no project matches', () => {
    const featured = {
      key: 'featured:kongdong',
      kind: 'featured',
      title: 'Kongdong Xianju Hotel',
      line: 'Wuxi, China · 2025 · Hospitality',
      to: '/cn/projects/kongdong',
    }
    expect(view('').previews).toMatchObject([featured])
    expect(view('aquarium').previews).toMatchObject([featured])
  })

  it('previews the highlighted project, or the top one when the highlight has no photo', () => {
    const { previews, groups } = view('hosp')
    expect(previews.map((item) => [item.kind, item.title])).toEqual([
      ['result', 'Kongdong Xianju Hotel'],
      ['result', 'Palace by the Lotus Lake'],
      ['result', 'Lotus Hall'],
    ])
    expect(previewFor(previews, 'project:hall')?.title).toBe('Lotus Hall')
    expect(previewFor(previews, groups[0]?.rows[0]?.key)?.title).toBe('Kongdong Xianju Hotel')
    expect(previewFor(view('lotus').previews, undefined)?.line).toBe(
      'Wuxi, China · 2018 · Hospitality',
    )
  })
})
