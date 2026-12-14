import { describe, expect, it } from 'vitest'
import { findOldAddress } from '../../functions/src/redirects/find.ts'
import { findRedirectProblems, planRedirects, withRedirects } from './redirects.ts'

const OLD = [
  { from: 'https://old.test/about-us/', to: '/contact' },
  { from: 'https://old.test/', to: '/cn' },
  { from: 'https://old.test/projects', to: '/projects' },
  { from: 'https://cn.test/news.php?page=1', to: '/cn/news' },
  { from: 'https://cn.test/news.php?page=2', to: '/cn/news' },
  { from: 'https://cn.test/case-info.php?classID=1&id=23', to: '/cn/projects/guanyin-altar' },
  { from: 'https://cn.test/case-info.php?id=24', to: '/cn/projects/han-museum' },
]

describe('T011-5 old addresses land on the new pages', () => {
  const plan = planRedirects(OLD)

  it('sends each old address to its page with one 301, leaving the home page and unchanged addresses alone', () => {
    expect(plan.redirects).toEqual([
      { source: '/about-us{,/}', destination: '/contact', type: 301 },
      { source: '/news.php{,/}', destination: '/cn/news', type: 301 },
    ])
    expect(plan.queries).toEqual({
      '/case-info.php': {
        'classID=1&id=23': '/cn/projects/guanyin-altar',
        'id=24': '/cn/projects/han-museum',
      },
    })
  })

  it('finds a query-string address whatever the order of its parts, and nothing else', () => {
    const find = (url: string) => findOldAddress(plan.queries, new URL(url))
    expect(find('https://site.test/case-info.php?id=23&classID=1')).toBe(
      '/cn/projects/guanyin-altar',
    )
    expect(find('https://site.test/case-info.php?id=99')).toBeUndefined()
    expect(find('https://site.test/elsewhere.php?id=24')).toBeUndefined()
  })

  it('names a redirect into a missing page or away from a real one', () => {
    const pages = new Set(['/cn', '/cn/news', '/cn/projects/guanyin-altar', '/news.php'])
    expect(findRedirectProblems(plan, pages)).toEqual([
      '/news.php redirects away from a page',
      'a redirect leads to /contact, which was not built',
      'a redirect leads to /cn/projects/han-museum, which was not built',
    ])
  })

  it('writes the redirects into the hosting config, sending query-string addresses to the function', () => {
    const config = {
      hosting: {
        public: 'out',
        rewrites: [
          { source: '/old.php', function: { functionId: 'oldAddress' } },
          { source: '/admin/**', destination: '/admin/index.html' },
        ],
      },
    }
    expect(withRedirects(config, plan)).toEqual({
      hosting: {
        public: 'out',
        redirects: plan.redirects,
        rewrites: [
          { source: '/case-info.php', function: { functionId: 'oldAddress' } },
          { source: '/admin/**', destination: '/admin/index.html' },
        ],
      },
    })
    expect(withRedirects({ hosting: {} }, planRedirects([]))).toEqual({ hosting: { rewrites: [] } })
  })
})
