import { describe, expect, it } from 'vitest'
import { findSeoProblems } from './seo-checks.ts'

const head = (title: string) =>
  `<title>${title}</title><meta name="description" content="Words">` +
  '<link rel="canonical" href="https://x.test/"><link rel="alternate" hreflang="en">' +
  '<link rel="alternate" hreflang="zh-Hans"><link rel="alternate" hreflang="x-default">' +
  '<meta property="og:image" content="https://x.test/a.webp">'
const page = (path: string, html: string) => ({ path, size: html.length, text: html })
const sitemap = (...paths: string[]) =>
  page('sitemap.xml', paths.map((path) => `<loc>https://x.test${path}</loc>`).join(''))

describe('T011-4 every built page can be found and shared', () => {
  it('passes pages with their own title, description, language links and share image', () => {
    const files = [
      page('index.html', head('Home')),
      page('cn/index.html', head('首页')),
      page('404.html', '<title>Not found</title>'),
      page('admin/index.html', ''),
      page('cn/dev/reveal/index.html', ''),
      sitemap('/', '/cn'),
    ]
    expect(findSeoProblems(files)).toEqual([])
  })

  it('names missing tags, shared titles and a sitemap that differs from the build', () => {
    const files = [
      page('index.html', head('Same')),
      page('news/index.html', head('Same')),
      page('contact/index.html', '<title>Contact</title>'),
      sitemap('/', '/news', '/gone'),
    ]
    expect(findSeoProblems(files)).toEqual([
      'contact/index.html is missing its description',
      'contact/index.html is missing its canonical link',
      'contact/index.html is missing its English link',
      'contact/index.html is missing its Chinese link',
      'contact/index.html is missing its x-default link',
      'contact/index.html is missing its share image',
      'index.html, news/index.html share the title "Same"',
      'sitemap.xml leaves out /contact',
      'sitemap.xml lists /gone, which was not built',
    ])
  })

  it('names a page without a title and a build without a sitemap', () => {
    expect(findSeoProblems([page('index.html', head('').replace('<title></title>', ''))])).toEqual([
      'index.html is missing its title',
      'sitemap.xml leaves out /',
    ])
  })
})
