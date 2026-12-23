import { describe, expect, it } from 'vitest'
import { pageMotion, scrollPlan } from './usePageChange'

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
    expect(move('/projects/', '/projects')).toBe('router')
  })

  it('goes back to where you were in the list you came from', () => {
    expect(move('/projects/x', '/projects')).toBe('list')
    expect(move('/cn/projects/x', '/cn/awards')).toBe('list')
    expect(move('/news/x', '/news')).toBe('list')
  })
})

const motion = (from: string, to: string, extra: { reduced?: boolean; photo?: boolean } = {}) =>
  pageMotion({ from, to, reduced: extra.reduced ?? false, clickedPhoto: extra.photo ?? false })

describe('motion on page change', () => {
  it('fades the page out and in, except News and Awards which arrive by themselves', () => {
    expect(motion('/', '/projects')).toBe('fade')
    expect(motion('/projects', '/contact')).toBe('fade')
    expect(motion('/contact', '/news')).toBe('direct')
    expect(motion('/cn/news', '/cn/awards')).toBe('direct')
  })

  it('carries the photo you clicked into its page, and back into the list', () => {
    expect(motion('/projects', '/projects/x', { photo: true })).toBe('carry')
    expect(motion('/awards', '/projects/x', { photo: true })).toBe('carry')
    expect(motion('/news', '/news/x', { photo: true })).toBe('carry')
    expect(motion('/projects/x', '/projects')).toBe('carry')
    expect(motion('/news/x', '/news')).toBe('carry')
    expect(motion('/', '/projects/x')).toBe('fade')
  })

  it('changes only the words when the language changes', () => {
    expect(motion('/news', '/cn/news')).toBe('relang')
  })

  it('does nothing when motion is reduced', () => {
    expect(motion('/', '/projects', { reduced: true })).toBe('none')
    expect(motion('/news', '/cn/news', { reduced: true })).toBe('none')
  })
})
