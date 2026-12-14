import { describe, expect, it } from 'vitest'
import { robotsTxt, shareImageUrl, sitemapPaths, sitemapXml, shortDescription } from './seo'

const site = 'https://example.test'

describe('T011-4 search-engine files', () => {
  it('lists the built pages, without the editor, files or fallback pages', () => {
    const built = ['/cn', '/', '/projects/a', '/404.html', '/200.html', '/search/en.json']
    const others = [
      '/admin',
      '/dev/reveal',
      '/cn/dev/reveal',
      '/projects?category=x',
      '/sitemap.xml',
    ]
    expect(sitemapPaths([...built, ...others])).toEqual(['/', '/cn', '/projects/a'])
  })

  it('writes full addresses into the sitemap and keeps search engines out of the editor', () => {
    expect(sitemapXml(site, ['/', '/cn/projects'])).toContain(
      '<url><loc>https://example.test/</loc></url>\n  <url><loc>https://example.test/cn/projects</loc></url>',
    )
    expect(robotsTxt(site)).toBe(
      'User-agent: *\nDisallow: /admin\n\nSitemap: https://example.test/sitemap.xml\n',
    )
  })

  it('shortens a description at a word, or anywhere in Chinese', () => {
    expect(shortDescription('Light  for\na town.')).toBe('Light for a town.')
    expect(shortDescription('one two three four five', 16)).toBe('one two three…')
    expect(shortDescription('灯光设计，'.repeat(10), 12)).toBe('灯光设计，灯光设计，灯…')
  })

  it('shares the full address of a photo no wider than 1200 pixels, or the site mark', () => {
    expect(shareImageUrl(site, { id: 'hall', width: 3000, height: 2000 })).toBe(
      'https://example.test/photos/hall/960.webp',
    )
    expect(shareImageUrl(site, undefined)).toBe('https://example.test/share.png')
  })
})
