import { cpSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { pageLinks } from './audit.ts'
import {
  parseCnCase,
  parseCnCaseList,
  parseCnHonor,
  parseCnNews,
  parseCnNewsCovers,
  parseCnTeamLinks,
  parseV1,
  type CnHonor,
  type CnNews,
  type CnProject,
  type V1,
} from './parse.ts'
import {
  failures,
  photos,
  readJson,
  sites,
  v1File,
  wordpressMedia,
  type Failure,
  type Photo,
} from './schema.ts'

export const SOURCE = '.cache/migrate/source'

export function restoreSource() {
  if (existsSync(join(SOURCE, 'sites.json'))) return
  const saved = process.env.MIGRATION_SOURCE
  if (!saved || !existsSync(join(saved, 'sites.json')))
    throw new Error(
      `The saved copy of the old sites is not in ${SOURCE}. Set MIGRATION_SOURCE to a folder holding it.`,
    )
  cpSync(saved, SOURCE, { recursive: true })
}

export interface Sources {
  sites: z.infer<typeof sites>
  v1: V1
  cn: {
    projects: CnProject[]
    news: CnNews[]
    honors: CnHonor[]
    team: number[]
    links: string[]
  }
  wordpress: z.infer<typeof wordpressMedia>
  photos: Photo[]
  failures: Failure[]
}

const numbered = (folder: string, prefix: string) =>
  readdirSync(folder)
    .flatMap((name) => {
      const id = new RegExp(`^${prefix}-(\\d+)\\.html$`).exec(name)?.[1]
      return id ? [{ id: Number(id), html: readFileSync(join(folder, name), 'utf8') }] : []
    })
    .sort((a, b) => a.id - b.id)

const optional = <T>(path: string, schema: z.ZodType<T[]>): T[] =>
  existsSync(path) ? readJson(path, schema) : []

export function readSources(root = SOURCE): Sources {
  if (root === SOURCE) restoreSource()
  const cn = join(root, 'cn')
  const where = readJson(join(root, 'sites.json'), sites)
  const absolute = (src: string) => new URL(src, where.cn).href
  const pages = readdirSync(cn).map((name) => readFileSync(join(cn, name), 'utf8'))
  const categories = parseCnCaseList(readFileSync(join(cn, 'case.php.html'), 'utf8'))
  const lists = join(root, 'cn-news-list')
  if (!existsSync(lists))
    throw new Error(`${lists} is missing: save the Chinese news list pages there.`)
  const covers = new Map(
    readdirSync(lists)
      .flatMap((name) => [...parseCnNewsCovers(readFileSync(join(lists, name), 'utf8'))])
      .map(([id, src]) => [id, absolute(src)]),
  )
  return {
    sites: where,
    v1: parseV1(readJson(join(root, 'v1/atl.json'), v1File)),
    cn: {
      projects: numbered(cn, 'case').map(({ id, html }) => {
        const project = parseCnCase(id, categories.get(id) ?? 0, html)
        return { ...project, images: project.images.map(absolute) }
      }),
      news: numbered(cn, 'news').map(({ id, html }) => {
        const news = parseCnNews(id, html)
        const body = news.body.map((block) =>
          block.type === 'image' ? { ...block, src: absolute(block.src) } : block,
        )
        const cover = covers.get(id)
        return { ...news, body, ...(cover ? { cover } : {}) }
      }),
      honors: numbered(cn, 'honor').map(({ id, html }) => {
        const honor = parseCnHonor(id, html)
        return { ...honor, images: honor.images.map(absolute) }
      }),
      team: parseCnTeamLinks(pages),
      links: pageLinks(pages, where.cn),
    },
    wordpress: readJson(join(root, 'wordpress/media.json'), wordpressMedia),
    photos: optional(join(root, 'photos.json'), photos),
    failures: optional(join(root, 'failures.json'), failures),
  }
}
