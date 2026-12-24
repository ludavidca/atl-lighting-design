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
  'art-culture/': '/projects?category=arts-and-culture',
  'awards/': '/awards',
  'bacheng-town/': '/projects/bacheng-town',
  'boromedo-hotel-and-international-conference-center/': '/projects/boromedo-hotel',
  'career/': '/contact',
  'category/projects/': '/projects',
  'city-landscape/': '/projects?category=city-and-landscape',
  'club-house-of-green-wave-gallery/': '/projects/club-house-of-green-wave-gallery',
  'commercial/': '/projects?category=commercial',
  'company/': '/',
  'confucian-palace/': '/projects/confucian-palace',
  'contact/': '/contact',
  'fangxia-hotel/': '/projects/fangxia-hotel',
  'gou-shan-li/': '/projects/gou-shan-li',
  'guanyin-altar/': '/projects/guanyin-altar',
  'gui-zong-resort/': '/projects/gui-zhong-resort',
  'headquarters-office-of-shanghai-real-estate-group/':
    '/projects/shanghai-land-group-headquarters-office',
  'home/': '/',
  'hospitality/': '/projects?category=hospitality',
  'huallywood-studio/': '/projects/huallywood-studio',
  'huancui-tower/': '/projects/huancui-tower',
  'jiangning-citizen-center/': '/projects/jiangning-citizen-center',
  'jinling-town/': '/projects/jinling-town',
  'junkang-spring-experience-centre/': '/projects/junkang-spring-experience-centre',
  'k2-pomegranate-club/': '/projects/k2-pomegranate-club',
  'lingshan-town-nianhua-bay/': '/projects/lingshan-town-nianhua-bay',
  'news-1/': '/news',
  'news-10/': '/news',
  'news-11/': '/news',
  'news-12/': '/news',
  'news-2/': '/news',
  'news-3/': '/news',
  'news-4/': '/news',
  'news-5/': '/news',
  'news-6/': '/news',
  'news-7/': '/news',
  'news-8/': '/news',
  'news-9-2/': '/news',
  'news/': '/news',
  'nianhua-bay-inn/': '/projects/nianhua-bay-guesthouses',
  'nishan-auditorium/': '/projects/nishan-auditorium',
  'nishan-binshe-hotel/': '/projects/nishan-binshe-hotel',
  'practice/': '/',
  'project-2/': '/projects',
  'project-3/': '/projects',
  'project-4/': '/projects',
  'projects-2/': '/projects',
  'sales-center-and-model-room-of-wutong-family/':
    '/projects/wutong-family-sales-center-and-showroom',
  'show-house-lingshan-zen-town/': '/projects/show-house-lingshan-zen-town',
  'silk-road-street/': '/projects/silk-road-street',
  'team/': '/',
  'thousand-buddha-hall-usnisa-palace/': '/projects/thousand-buddha-hall-usnisa-palace',
  'usnisa-palace/': '/projects/usnisa-palace',
  'values/': '/',
  'walnew-house/': '/projects/walnew-house',
  'yuan-jia-village/': '/projects/yuan-jia-village',
  'yunshu-therapy-house/': '/projects/yunshu-therapy-house',
  'zen-state-scenery-usnisa-palace/': '/projects/zen-state-scenery-usnisa-palace',
}

const CN_PAGES: Record<string, string> = {
  '': '/cn',
  'index.php': '/cn',
  'main.php': '/cn',
  'about.php': '/cn',
  'about-lc.php': '/cn',
  'about-team.php': '/cn',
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
  for (const id of sources.cn.team) cn(`about-team-info.php?id=${String(id)}`, '/cn')
  for (let page = 1; page <= sources.cn.news.length; page++)
    cn(`about-news.php?page=${String(page)}`, '/cn/news')
  for (const [page, to] of Object.entries(CN_PAGES)) cn(page, to)
  return found
}
