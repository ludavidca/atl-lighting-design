import type { Matches } from './schema.ts'
import type { Sources } from './sources.ts'

export function unaccounted(sources: Sources, matches: Matches): string[] {
  const excluded = new Set(matches.excluded.map(({ ref }) => ref))
  return [
    ...sources.v1.projects
      .filter((p) => !matches.projects.some((m) => m.v1 === p.key))
      .map((p) => `v1:${p.key}`),
    ...sources.v1.news
      .filter((n) => !matches.news.some((m) => m.v1 === n.key))
      .map((n) => `v1:${n.key}`),
    ...sources.v1.awards
      .flatMap((a) => a.names)
      .filter((name) => !matches.awards.some((m) => m.v1 === name)),
    ...sources.cn.projects
      .filter((p) => !matches.projects.some((m) => m.cn === p.id || m.cnShared === p.id))
      .map((p) => `cn-case:${String(p.id)}`),
    ...sources.cn.news
      .filter((n) => !matches.news.some((m) => m.cn === n.id))
      .map((n) => `cn-news:${String(n.id)}`),
    ...sources.cn.honors
      .filter((h) => !matches.awards.some((m) => m.honor === h.id))
      .map((h) => `cn-honor:${String(h.id)}`),
  ].filter((ref) => !excluded.has(ref))
}

export function pageLinks(pages: string[], site: string): string[] {
  const origin = new URL(site).origin
  const links = pages.flatMap((html) =>
    [...html.matchAll(/href="([^"]*)"/g)].flatMap(([, href]) => {
      const url = new URL(href.replaceAll('&amp;', '&'), site)
      url.hash = ''
      return url.origin === origin && /(\.php|\/)$/.test(url.pathname) ? [url.href] : []
    }),
  )
  return [...new Set(links)].sort()
}

export const unredirected = (links: string[], redirects: { from: string }[]) => {
  const from = new Set(redirects.map((redirect) => redirect.from))
  return links.filter((link) => !from.has(link))
}
