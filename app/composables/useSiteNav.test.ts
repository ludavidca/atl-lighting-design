import { describe, expect, it } from 'vitest'
import { currentSection, isLanguageSwitch, navItems, pathWithoutLocale } from './useSiteNav'

describe('site nav', () => {
  it.each([
    ['/projects', 'projects'],
    ['/projects/confucian-palace', 'projects'],
    ['/news/', 'news'],
    ['/cn/projects/confucian-palace', 'projects'],
    ['/cn/awards', 'awards'],
    ['/', undefined],
    ['/cn/', undefined],
    ['/projectsx', undefined],
    ['/dev/components', undefined],
  ])('marks the section of %s', (path, section) => {
    expect(currentSection(path)).toBe(section)
  })

  it('lists only sections whose page exists, with the current one marked', () => {
    const items = navItems({
      current: 'news',
      pathOf: (section) => `/cn/${section}`,
      exists: (path) => path !== '/cn/contact',
    })
    expect(items).toEqual([
      { section: 'projects', path: '/cn/projects', current: false },
      { section: 'news', path: '/cn/news', current: true },
      { section: 'awards', path: '/cn/awards', current: false },
    ])
  })

  it('strips the language from a path', () => {
    expect(pathWithoutLocale('/cn/projects/x')).toBe('/projects/x')
    expect(pathWithoutLocale('/cn')).toBe('/')
    expect(pathWithoutLocale('/projects/x/')).toBe('/projects/x')
    expect(pathWithoutLocale('/')).toBe('/')
  })

  it('tells a language switch from a page change', () => {
    expect(isLanguageSwitch('/news', '/cn/news')).toBe(true)
    expect(isLanguageSwitch('/cn/', '/')).toBe(true)
    expect(isLanguageSwitch('/news', '/awards')).toBe(false)
    expect(isLanguageSwitch('/news', '/news')).toBe(false)
    expect(isLanguageSwitch(null, '/news')).toBe(false)
  })
})
