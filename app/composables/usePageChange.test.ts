import { describe, expect, it } from 'vitest'
import { scrollPlan } from './usePageChange'

const move = (from: string, to: string, extra: { hash?: string; history?: boolean } = {}) =>
  scrollPlan({ from, to, hash: extra.hash ?? '', history: extra.history ?? false })

describe('scroll on page change', () => {
  it('goes to the top before the new page shows, so it is never seen jumping', () => {
    expect(move('/news', '/awards')).toBe('top-early')
  })

  it('keeps the place when only the language changes', () => {
    expect(move('/news', '/cn/news')).toBe('keep')
    expect(move('/cn/projects/x', '/projects/x')).toBe('keep')
  })

  it('leaves Back, Forward and links to a heading to the router', () => {
    expect(move('/news', '/awards', { history: true })).toBe('router')
    expect(move('/news', '/awards', { hash: '#2024' })).toBe('router')
    expect(move('/news', '/news')).toBe('router')
  })
})
