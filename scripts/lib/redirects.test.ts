import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findOldAddress } from '../../functions/src/redirects/find.ts'
import { validateContent } from '../../shared/schema/validate.ts'
import { readContent } from './content-files.ts'
import {
  findRedirectProblems,
  oldAddresses,
  planRedirects,
  reservedSlugs,
  unknownTargets,
  withFallbacks,
  withRedirects,
} from './redirects.ts'

const OLD = [
  { from: 'https://old.test/about-us/', to: '/contact' },
  { from: 'https://old.test/', to: '/cn' },
  { from: 'https://old.test/projects', to: '/projects' },
  { from: 'https://old.test/projects/commercial', to: '/projects?category=commercial' },
  { from: 'https://cn.test/news.php?page=1', to: '/cn/news' },
  { from: 'https://cn.test/news.php?page=2', to: '/cn/news' },
  { from: 'https://cn.test/case-info.php?classID=1&id=23', to: '/cn/projects/guanyin-altar' },
  { from: 'https://cn.test/case-info.php?classID=1&id=24', to: '/cn/projects/han-museum' },
  { from: 'https://cn.test/case.php', to: '/cn/projects' },
  { from: 'https://cn.test/case.php?classID=5', to: '/cn/projects?category=commercial' },
]
const LISTS = ['/contact', '/projects', '/cn/projects', '/cn/news']

describe('T011-5 old addresses land on the new pages', () => {
  const plan = planRedirects(OLD)

  it('sends each old address to its page with one 301, leaving the home page and unchanged addresses alone', () => {
    expect(plan.redirects).toEqual([
      { source: '/about-us{,/}', destination: '/contact', type: 301 },
      { source: '/news.php{,/}', destination: '/cn/news', type: 301 },
      {
        source: '/projects/commercial{,/}',
        destination: '/projects?category=commercial',
        type: 301,
      },
    ])
  })

  it('finds a query-string address by the part that names the page, whatever else is added', () => {
    const find = (address: string) => findOldAddress(plan.queries, address)
    for (const query of ['classID=1&id=23', 'id=23', 'id=23&from=singlemessage&utm_source=x'])
      expect(find(`/case-info.php?${query}`)).toBe('/cn/projects/guanyin-altar')
    expect(find('/case.php?classID=5&page=2')).toBe('/cn/projects?category=commercial')
    expect(find('/case.php?classID=99')).toBe('/cn/projects')
    for (const address of [
      '/case-info.php?id=99',
      '/case-info.php?id=__proto__',
      '/case-info.php',
      '/elsewhere.php?id=24',
      '//',
      '//x:99999/',
    ])
      expect(find(address)).toBeUndefined()
  })

  it('refuses old addresses that no single part tells apart, and targets on another site', () => {
    expect(() =>
      planRedirects([
        { from: 'https://a.test/x.php?a=1&b=1', to: '/1' },
        { from: 'https://a.test/x.php?a=1&b=2', to: '/2' },
        { from: 'https://a.test/x.php?a=2&b=1', to: '/3' },
      ]),
    ).toThrow('/x.php')
    for (const to of ['https://elsewhere.test/', '//elsewhere.test/', 'news'])
      expect(oldAddresses.safeParse([{ from: 'https://old.test/x', to }]).success).toBe(false)
  })

  it('refuses an old address that Firebase would read as a pattern', () => {
    for (const path of ['*', 'news/*', '{a,b}', '(x)', '!x', '[x]'])
      expect(oldAddresses.safeParse([{ from: `https://old.test/${path}`, to: '/' }]).success).toBe(
        false,
      )
  })

  it('refuses a new target that was never a page, but not one deleted since', () => {
    const none = { redirects: [], queries: {} }
    const content = new Set(['/cn/projects/guanyin-altar'])
    expect(unknownTargets(plan, none, content)).toEqual(['/cn/projects/han-museum'])
    expect(unknownTargets(plan, plan, new Set())).toEqual([])
  })

  it('sends old addresses of a hidden or deleted page to its list, and names any other missing page', () => {
    const pages = new Set([...LISTS, '/cn/projects/guanyin-altar'])
    const { plan: built, missing } = withFallbacks(plan, pages)
    expect(missing).toEqual(['/cn/projects/han-museum'])
    expect(findOldAddress(built.queries, '/case-info.php?id=24')).toBe('/cn/projects')
    expect(findOldAddress(built.queries, '/case-info.php?id=23')).toBe('/cn/projects/guanyin-altar')
    expect(findRedirectProblems(built, pages)).toEqual([])
    pages.delete('/contact')
    pages.add('/news.php')
    expect(findRedirectProblems(built, pages)).toEqual([
      '/news.php redirects away from a page',
      'a redirect leads to /contact, which was not built',
    ])
  })

  it('writes the redirects into the hosting config, sending query-string addresses to the function', () => {
    const old = { source: '/old.php', function: { functionId: 'oldAddress' } }
    const admin = { source: '/admin/**', destination: '/admin/index.html' }
    const config = { hosting: { public: 'out', rewrites: [old, admin] } }
    expect(withRedirects(config, plan)).toEqual({
      hosting: {
        public: 'out',
        redirects: plan.redirects,
        rewrites: [
          { source: '/case-info.php', function: { functionId: 'oldAddress' } },
          { source: '/case.php', function: { functionId: 'oldAddress' } },
          admin,
        ],
      },
    })
  })
})

describe('T011-5 the saved old addresses', () => {
  const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))
  const plan = planRedirects(oldAddresses.parse(read('scripts/migrate/redirects.json')))

  it('covers every page of the old WordPress site', () => {
    const sources = new Set(plan.redirects.map(({ source }) => source.replace('{,/}', '')))
    const same = new Set(['/', '/awards', '/contact', '/news'])
    const pages = (read('scripts/migrate/wordpress-pages.json') as string[]).map((path) =>
      path.replace(/(.)\/$/, '$1'),
    )
    expect(pages.filter((path) => !sources.has(path) && !same.has(path))).toEqual([])
  })

  it('stops a new project or story from taking an old address, before it is published', () => {
    const current = readContent('tests/fixtures/content')
    if (current.kind !== 'read') throw new Error('No fixture content')
    const taken = reservedSlugs(plan)
    expect(taken.projects).toContain('commercial')
    for (const [folder, [slug]] of Object.entries(taken)) {
      const file = Object.keys(current.files).find((name) => name.startsWith(`${folder}/`)) ?? ''
      const text = JSON.stringify({ ...(JSON.parse(current.files[file]) as object), slug })
      const { errors } = validateContent(
        { ...current.files, [`${folder}/${slug}.json`]: text },
        { photos: 'skip' },
      )
      const problem = errors.find(
        (error) => error.file === `${folder}/${slug}.json` && error.field === 'slug',
      )
      expect(problem?.message.en).toContain('old site')
      expect(problem?.message.cn).toContain('旧网站')
    }
  })
})
