import { LOCALES } from '../../shared/schema/locales'

export const SITE_SECTIONS = ['projects', 'news', 'awards', 'contact'] as const

export type SiteSection = (typeof SITE_SECTIONS)[number]

export interface NavItem {
  section: SiteSection
  path: string
  current: boolean
}

export function pathWithoutLocale(path: string): string {
  const parts = path.split('/').filter(Boolean)
  const rest = (LOCALES as readonly string[]).includes(parts[0] ?? '') ? parts.slice(1) : parts
  return `/${rest.join('/')}`
}

export function isLanguageSwitch(from: string | null | undefined, to: string): boolean {
  return !!from && from !== to && pathWithoutLocale(from) === pathWithoutLocale(to)
}

export function currentSection(path: string): SiteSection | undefined {
  const first = pathWithoutLocale(path).split('/')[1]
  return SITE_SECTIONS.find((section) => section === first)
}

export function navItems(options: {
  current: SiteSection | undefined
  pathOf: (section: SiteSection) => string
  exists: (path: string) => boolean
}): NavItem[] {
  return SITE_SECTIONS.map((section) => ({
    section,
    path: options.pathOf(section),
    current: section === options.current,
  })).filter((item) => options.exists(item.path))
}

export function useSiteNav() {
  const route = useRoute()
  const router = useRouter()
  const localePath = useLocalePath()
  return computed(() =>
    navItems({
      current: currentSection(route.path),
      pathOf: (section) => localePath(`/${section}`),
      exists: (path) => router.resolve(path).matched.length > 0,
    }),
  )
}
