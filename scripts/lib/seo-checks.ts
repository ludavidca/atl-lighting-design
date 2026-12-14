import { LOCALES } from '../../shared/schema/locales.ts'
import type { OutputFile } from './output-checks.ts'

const FALLBACK_PAGES = new Set(['200.html', '404.html'])
const NOT_PAGES = new RegExp(`^((${LOCALES.join('|')})/)?(admin|dev)/`)
const NEEDED: [string, RegExp][] = [
  ['description', /<meta name="description" content="[^"]+"/],
  ['canonical link', /<link[^>]*rel="canonical"/],
  ['English link', /<link[^>]*hreflang="en"/],
  ['Chinese link', /<link[^>]*hreflang="zh-Hans"/],
  ['x-default link', /<link[^>]*hreflang="x-default"/],
  ['share image', /<meta property="og:image" content="https:\/\/[^"]+"/],
]

export function pageRoute(path: string): string | undefined {
  if (!path.endsWith('.html') || FALLBACK_PAGES.has(path) || NOT_PAGES.test(path)) {
    return undefined
  }
  return `/${path.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '')}`
}

const titleOf = (html: string) =>
  /<title>([^<]*)<\/title>/.exec(html)?.[1]?.replace(/\s+/g, ' ').trim()

export function findSeoProblems(files: OutputFile[]): string[] {
  const pages = files.flatMap((file) => {
    const route = pageRoute(file.path)
    return route && file.text !== undefined ? [{ route, path: file.path, html: file.text }] : []
  })
  const problems = pages.flatMap(({ path, html }) => [
    ...(titleOf(html) ? [] : [`${path} is missing its title`]),
    ...NEEDED.filter(([, pattern]) => !pattern.test(html)).map(
      ([what]) => `${path} is missing its ${what}`,
    ),
  ])

  const byTitle = Map.groupBy(pages, ({ html }) => titleOf(html) ?? '')
  for (const [title, same] of byTitle) {
    if (title && same.length > 1) {
      problems.push(`${same.map((page) => page.path).join(', ')} share the title "${title}"`)
    }
  }

  const sitemap = files.find((file) => file.path === 'sitemap.xml')?.text ?? ''
  const listed = new Set(
    [...sitemap.matchAll(/<loc>https?:\/\/[^/<]+([^<]*)<\/loc>/g)].map(([, path]) => path),
  )
  const built = new Set(pages.map((page) => page.route))
  for (const route of built)
    if (!listed.has(route)) problems.push(`sitemap.xml leaves out ${route}`)
  for (const route of listed)
    if (!built.has(route)) problems.push(`sitemap.xml lists ${route}, which was not built`)
  return problems
}
