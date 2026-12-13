import { describe, expect, it } from 'vitest'
import {
  SITE_SECTIONS,
  currentSection,
  isLanguageSwitch,
  navItems,
  pathWithoutLocale,
} from './useSiteNav'

describe('site nav', () => {
  it('has the four canvas sections in order', () => {
    expect(SITE_SECTIONS).toEqual(['projects', 'news', 'awards', 'contact'])
  })

  it('marks the section of the current page, including pages under it', () => {
    expect(currentSection('/projects')).toBe('projects')
    expect(currentSection('/projects/confucian-palace')).toBe('projects')
    expect(currentSection('/news/')).toBe('news')
  })

  it('reads the section under /cn/ too', () => {
    expect(currentSection('/cn/projects/confucian-palace')).toBe('projects')
    expect(currentSection('/cn/awards')).toBe('awards')
  })

  it('marks nothing on home or an unknown page', () => {
    expect(currentSection('/')).toBeUndefined()
    expect(currentSection('/cn/')).toBeUndefined()
    expect(currentSection('/projectsx')).toBeUndefined()
    expect(currentSection('/dev/components')).toBeUndefined()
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
