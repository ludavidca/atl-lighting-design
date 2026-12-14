import { describe, expect, it, vi } from 'vitest'
import { isCounted, linkEvent, routeEvent, sendToUmami, umamiBody } from './analytics'

const visit = (path: string, query: Record<string, unknown> = {}) => ({ path, query })
const page = {
  hostname: 'example.test',
  language: 'en',
  referrer: '',
  screen: '390x844',
  title: 'Projects',
  url: '/projects',
}

describe('T011-6 what is recorded', () => {
  it('names the clicks on phone, email and map links, and nothing else', () => {
    expect(linkEvent('tel:+862152137649')).toEqual({ name: 'phone' })
    expect(linkEvent('mailto:art@example.test')).toEqual({ name: 'email' })
    expect(linkEvent('https://uri.amap.com/search?keyword=x')).toEqual({ name: 'address' })
    expect(linkEvent('https://www.google.com/maps/search/?api=1&query=x')).toEqual({
      name: 'address',
    })
    expect(linkEvent('/projects')).toBeUndefined()
  })

  it('names a language switch, a filter change and opening a project', () => {
    expect(routeEvent(visit('/cn/news'), visit('/news'))).toEqual({
      name: 'language-switch',
      value: '/cn/news',
    })
    expect(routeEvent(visit('/projects', { category: 'commercial' }), visit('/projects'))).toEqual({
      name: 'filter',
      value: 'commercial',
    })
    expect(routeEvent(visit('/cn/projects'), visit('/cn/projects', { category: 'x' }))).toEqual({
      name: 'filter',
      value: 'all',
    })
    expect(routeEvent(visit('/cn/projects/a'), visit('/cn/projects'))).toEqual({
      name: 'project-open',
      value: 'a',
    })
    expect(routeEvent(visit('/news'), visit('/'))).toBeUndefined()
  })

  it('records nothing from the editor', () => {
    expect(isCounted('/admin')).toBe(false)
    expect(isCounted('/admin/preview')).toBe(false)
    expect(isCounted('/administration-building')).toBe(true)
  })

  it('sends a page view or a named event, and stays quiet when Umami is unreachable', async () => {
    expect(umamiBody('site-id', page).payload).toEqual({ website: 'site-id', ...page })
    expect(
      umamiBody('site-id', page, { name: 'filter', value: 'commercial' }).payload,
    ).toMatchObject({
      name: 'filter',
      data: { value: 'commercial' },
    })
    const blocked = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('blocked'))
    await expect(sendToUmami({}, blocked)).resolves.toBeUndefined()
    expect(blocked).toHaveBeenCalledOnce()
  })
})
