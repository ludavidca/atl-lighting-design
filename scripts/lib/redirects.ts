import { z } from 'zod'
import type { QueryPage, QueryTable } from '../../functions/src/redirects/find.ts'

const GLOB = /[*!()[\]]|%7[BD]/i

export const oldAddresses = z
  .array(
    z.strictObject({
      from: z
        .url({ protocol: /^https?$/ })
        .refine(
          (from) => !GLOB.test(new URL(from).pathname),
          'has a character Firebase reads as a pattern',
        ),
      to: z.string().regex(/^\/(?!\/)\S*$/),
    }),
  )
  .min(1)
type OldAddress = z.infer<typeof oldAddresses>[number]

interface HostingRedirect {
  source: string
  destination: string
  type: 301
}
export interface RedirectPlan {
  redirects: HostingRedirect[]
  queries: QueryTable
}

const OLD_ADDRESS_FUNCTION = 'oldAddress'

interface Entry {
  params: URLSearchParams
  to: string
}

function queryPage(path: string, entries: Entry[]): QueryPage {
  const known = entries.filter(({ params }) => params.size > 0)
  for (const param of new Set(known.flatMap(({ params }) => [...params.keys()]))) {
    const pages = new Map<string, string>()
    const decides = known.every(({ params, to }) => {
      const value = params.get(param)
      if (value === null || (pages.get(value) ?? to) !== to) return false
      pages.set(value, to)
      return true
    })
    if (!decides) continue
    const otherwise = entries.find(({ params }) => params.size === 0)?.to
    return { param, pages: Object.fromEntries(pages), ...(otherwise ? { otherwise } : {}) }
  }
  throw new Error(`No single part of the address tells the ${path} pages apart`)
}

export function planRedirects(list: OldAddress[]): RedirectPlan {
  const byPath = Map.groupBy(
    list.map(({ from, to }) => ({ url: new URL(from), to })),
    ({ url }) => url.pathname.replace(/(.)\/$/, '$1'),
  )
  const plan: RedirectPlan = { redirects: [], queries: {} }
  for (const [path, entries] of [...byPath].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const targets = new Set(entries.map(({ to }) => to))
    if (path === '/' || (targets.size === 1 && targets.has(path))) continue
    if (targets.size === 1) {
      plan.redirects.push({ source: `${path}{,/}`, destination: [...targets].join(''), type: 301 })
    } else {
      plan.queries[path] = queryPage(
        path,
        entries.map(({ url, to }) => ({ params: url.searchParams, to })),
      )
    }
  }
  return plan
}

const pathOf = ({ source }: HostingRedirect) => source.replace('{,/}', '')

export function reservedSlugs(plan: RedirectPlan): Record<'projects' | 'news', string[]> {
  const under = (folder: string) =>
    plan.redirects.flatMap(
      (redirect) => new RegExp(`^(?:/cn)?/${folder}/([^/]+)$`).exec(pathOf(redirect))?.[1] ?? [],
    )
  return { projects: under('projects'), news: under('news') }
}

const ITEM = /^((?:\/cn)?\/(?:projects|news))\/[^/]+$/

export function withFallbacks(plan: RedirectPlan, pages: ReadonlySet<string>) {
  const missing = new Set<string>()
  const target = (to: string) => {
    const list = ITEM.exec(to)?.[1]
    if (!list || pages.has(to)) return to
    missing.add(to)
    return list
  }
  const resolved: RedirectPlan = {
    redirects: plan.redirects.map((redirect) => ({
      ...redirect,
      destination: target(redirect.destination),
    })),
    queries: Object.fromEntries(
      Object.entries(plan.queries).map(([path, page]) => [
        path,
        {
          ...page,
          pages: Object.fromEntries(
            Object.entries(page.pages).map(([value, to]) => [value, target(to)]),
          ),
        },
      ]),
    ),
  }
  return { plan: resolved, missing: [...missing] }
}

function destinations({ redirects, queries }: RedirectPlan): string[] {
  const all = [
    ...redirects.map(({ destination }) => destination),
    ...Object.values(queries).flatMap(({ pages, otherwise }) => [
      ...Object.values(pages),
      ...(otherwise ? [otherwise] : []),
    ]),
  ]
  return [...new Set(all)]
}

export function unknownTargets(
  plan: RedirectPlan,
  written: RedirectPlan,
  content: ReadonlySet<string>,
): string[] {
  const before = new Set(destinations(written))
  return destinations(plan).filter((to) => ITEM.test(to) && !content.has(to) && !before.has(to))
}

export function findRedirectProblems(plan: RedirectPlan, pages: ReadonlySet<string>): string[] {
  const sources = [...plan.redirects.map(pathOf), ...Object.keys(plan.queries)]
  return [
    ...sources
      .filter((path) => pages.has(path))
      .map((path) => `${path} redirects away from a page`),
    ...destinations(plan)
      .filter((to) => !pages.has(to.replace(/[?#].*$/, '')))
      .map((to) => `a redirect leads to ${to}, which was not built`),
  ]
}

interface Rewrite {
  source: string
  destination?: string
  function?: { functionId: string }
}
export interface HostingConfig {
  hosting: { redirects?: HostingRedirect[]; rewrites?: Rewrite[] }
}

export function withRedirects<T extends HostingConfig>(config: T, plan: RedirectPlan): T {
  const own = (config.hosting.rewrites ?? []).filter(
    (rewrite) => rewrite.function?.functionId !== OLD_ADDRESS_FUNCTION,
  )
  const old = Object.keys(plan.queries).map((source) => ({
    source,
    function: { functionId: OLD_ADDRESS_FUNCTION },
  }))
  const { redirects: _, ...hosting } = config.hosting
  return {
    ...config,
    hosting: {
      ...hosting,
      ...(plan.redirects.length ? { redirects: plan.redirects } : {}),
      rewrites: [...old, ...own],
    },
  }
}
