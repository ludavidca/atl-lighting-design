import { isLanguageSwitch, pathWithoutLocale } from './useSiteNav'

const UMAMI = 'https://gateway.umami.is/api/send'

type EventName = 'language-switch' | 'filter' | 'project-open' | 'phone' | 'email' | 'address'

export interface SiteEvent {
  name: EventName
  value?: string
}

export interface Visit {
  path: string
  query: Record<string, unknown>
}

export interface Page {
  hostname: string
  language: string
  referrer: string
  screen: string
  title: string
  url: string
}

const MAPS = /^https:\/\/(uri\.amap\.com|www\.google\.com\/maps)\//

export function isCounted(path: string): boolean {
  return !/^\/admin(\/|$)/.test(path)
}

export function linkEvent(href: string): SiteEvent | undefined {
  if (href.startsWith('tel:')) return { name: 'phone' }
  if (href.startsWith('mailto:')) return { name: 'email' }
  if (MAPS.test(href)) return { name: 'address' }
  return undefined
}

export function routeEvent(to: Visit, from: Visit): SiteEvent | undefined {
  if (isLanguageSwitch(from.path, to.path)) return { name: 'language-switch', value: to.path }
  const page = pathWithoutLocale(to.path)
  const category = (visit: Visit) =>
    typeof visit.query.category === 'string' ? visit.query.category : 'all'
  if (page === '/projects' && to.path === from.path && category(to) !== category(from)) {
    return { name: 'filter', value: category(to) }
  }
  const project = /^\/projects\/([^/]+)$/.exec(page)?.[1]
  if (project && to.path !== from.path) return { name: 'project-open', value: project }
  return undefined
}

export function umamiBody(website: string, page: Page, event?: SiteEvent) {
  return {
    type: 'event',
    payload: {
      website,
      ...page,
      ...(event && { name: event.name, ...(event.value && { data: { value: event.value } }) }),
    },
  }
}

export async function sendToUmami(body: object, send: typeof fetch = fetch): Promise<void> {
  try {
    await send(UMAMI, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    })
  } catch {
    return
  }
}
