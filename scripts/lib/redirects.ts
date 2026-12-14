import { queryKey, type QueryTable } from '../../functions/src/redirects/find.ts'

export interface OldAddress {
  from: string
  to: string
}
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

export function planRedirects(list: OldAddress[]): RedirectPlan {
  const byPath = Map.groupBy(
    list.map(({ from, to }) => ({ url: new URL(from), to })),
    ({ url }) => url.pathname.replace(/(.)\/$/, '$1'),
  )
  const plan: RedirectPlan = { redirects: [], queries: {} }
  for (const [path, entries] of [...byPath].sort(([a], [b]) => a.localeCompare(b))) {
    const targets = new Set(entries.map(({ to }) => to))
    if (path === '/' || (targets.size === 1 && targets.has(path))) continue
    if (targets.size === 1) {
      plan.redirects.push({ source: `${path}{,/}`, destination: [...targets].join(''), type: 301 })
    } else {
      plan.queries[path] = Object.fromEntries(
        entries.map(({ url, to }) => [queryKey(url.searchParams), to]),
      )
    }
  }
  return plan
}

export function findRedirectProblems(plan: RedirectPlan, pages: ReadonlySet<string>): string[] {
  const sources = [
    ...plan.redirects.map(({ source }) => source.replace('{,/}', '')),
    ...Object.keys(plan.queries),
  ]
  const destinations = [
    ...plan.redirects.map(({ destination }) => destination),
    ...Object.values(plan.queries).flatMap((table) => Object.values(table)),
  ]
  return [
    ...sources
      .filter((path) => pages.has(path))
      .map((path) => `${path} redirects away from a page`),
    ...[...new Set(destinations)]
      .filter((to) => !pages.has(to.replace(/[?#].*$/, '').replace(/(.)\/$/, '$1')))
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
