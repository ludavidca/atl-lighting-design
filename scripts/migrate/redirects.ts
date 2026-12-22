import type { Matches } from './schema.ts'
import type { Sources } from './sources.ts'

export interface Redirect {
  from: string
  to: string
}

const v1Slug = (text: string) =>
  encodeURIComponent(text)
    .toLowerCase()
    .replace(/%[0-9a-f]{2}/g, '-')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

const WORDPRESS_PAGES: Record<string, string> = {
  'projects-2/': '/projects',
  'awards/': '/awards',
  'career/': '/contact',
  'contact/': '/contact',
  'news/': '/news',
}

const CN_PAGES: Record<string, string> = {
  '': '/cn/',
  'index.php': '/cn/',
  'main.php': '/cn/',
  'about.php': '/cn/',
  'about-lc.php': '/cn/',
  'about-team.php': '/cn/',
  'case.php': '/cn/projects',
  'honor.php': '/cn/awards',
  'about-news.php': '/cn/news',
  'contact.php': '/cn/contact',
  'contact-zp.php': '/cn/contact',
}

function cnCategories(sources: Sources, matches: Matches): Map<number, string> {
  const votes = new Map<number, Map<string, number>>()
  for (const match of matches.projects) {
    const page = sources.cn.projects.find((project) => project.id === match.cn)
    if (!page) continue
    const counts = votes.get(page.categoryId) ?? new Map<string, number>()
    counts.set(match.category, (counts.get(match.category) ?? 0) + 1)
    votes.set(page.categoryId, counts)
  }
  return new Map(
    [...votes]
      .sort(([a], [b]) => a - b)
      .map(([classId, counts]) => [
        classId,
        [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0][0],
      ]),
  )
}

export function redirects(sources: Sources, matches: Matches): Redirect[] {
  const found: Redirect[] = []
  const v1 = (path: string, to: string) =>
    found.push({ from: new URL(path, sources.sites.v1).href, to })
  const cn = (path: string, to: string) =>
    found.push({ from: new URL(path, sources.sites.cn).href, to })

  for (const category of new Set(sources.v1.projects.map((p) => p.category))) {
    v1(`projects/${v1Slug(category)}`, `/projects?category=${category}`)
  }
  for (const project of sources.v1.projects) {
    const match = matches.projects.find((m) => m.v1 === project.key)
    v1(
      `projects/${v1Slug(project.category)}/${v1Slug(project.key)}`,
      match ? `/projects/${match.slug}` : '/projects',
    )
  }
  const wordpress = (path: string, to: string) =>
    found.push({ from: new URL(path, sources.sites.wordpress).href, to })
  for (const project of sources.v1.projects) {
    const match = matches.projects.find((m) => m.v1 === project.key)
    if (match) wordpress(`${v1Slug(project.key)}/`, `/projects/${match.slug}`)
  }
  for (const [page, to] of Object.entries(WORDPRESS_PAGES)) wordpress(page, to)
  for (const news of sources.v1.news) {
    const match = matches.news.find((m) => m.v1 === news.key)
    v1(`news/${v1Slug(news.key)}`, match ? `/news/${match.slug}` : '/news')
  }
  for (const project of sources.cn.projects) {
    const match = matches.projects.find((m) => m.cn === project.id)
    cn(
      `case-info.php?classID=${String(project.categoryId)}&id=${String(project.id)}`,
      match ? `/cn/projects/${match.slug}` : '/cn/projects',
    )
  }
  for (const news of sources.cn.news) {
    const match = matches.news.find((m) => m.cn === news.id)
    cn(`about-news-info.php?id=${String(news.id)}`, match ? `/cn/news/${match.slug}` : '/cn/news')
  }
  for (const honor of sources.cn.honors) cn(`honor-info.php?id=${String(honor.id)}`, '/cn/awards')
  for (const [classId, category] of cnCategories(sources, matches))
    cn(`case.php?classID=${String(classId)}`, `/cn/projects?category=${category}`)
  for (const id of sources.cn.team) cn(`about-team-info.php?id=${String(id)}`, '/cn/')
  for (let page = 1; page <= sources.cn.news.length; page++)
    cn(`about-news.php?page=${String(page)}`, '/cn/news')
  for (const [page, to] of Object.entries(CN_PAGES)) cn(page, to)
  return found
}
