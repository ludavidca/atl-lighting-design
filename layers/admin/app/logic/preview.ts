import { awards, categories, order, type Image } from '../../../../shared/schema/content'
import type { Locale } from '../../../../shared/schema/locales'
import { photoFolder } from '../../../../shared/schema/photos'
import type { PhotoSources } from '../../../../app/composables/photos'
import {
  gridOrder,
  projectIndex,
  projectPage,
  summary,
} from '../../../../app/composables/useProjects'
import { publicRecord } from '../../../../app/composables/usePublicContent'
import type { ProjectFile } from './draft'

export type PreviewPage = { kind: 'projects' } | { kind: 'project'; slug: string }

export interface PreviewInput {
  files: Record<string, string>
  photos: Record<string, string>
  page: PreviewPage
  lang: Locale
}

const PROJECT = /^projects\/[^/]+\.json$/

function read<T>(
  files: Record<string, string>,
  path: string,
  rule: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
): T | undefined {
  const text = files[path]
  if (text === undefined) return undefined
  const parsed = rule.safeParse(JSON.parse(text))
  return parsed.success ? parsed.data : undefined
}

function previewSite(files: Record<string, string>) {
  const projects = Object.entries(files)
    .filter(([path]) => PROJECT.test(path))
    .map(([, text]) => JSON.parse(text) as ProjectFile)
    .flatMap((project) => {
      const cover = project.cover ?? project.images[0]
      return project.hidden || !cover ? [] : [publicRecord({ ...project, cover })]
    })
  const index = projectIndex(
    projects,
    read(files, 'categories.json', categories),
    read(files, 'order.json', order),
  )
  const found = read(files, 'awards.json', awards)
  return { ...index, awards: found && publicRecord(found) }
}

export function previewList(files: Record<string, string>) {
  const { ordered } = previewSite(files)
  return gridOrder(ordered.map(summary), null)
}

export function previewProject(files: Record<string, string>, slug: string) {
  const site = previewSite(files)
  const all = read(files, 'categories.json', categories) ?? []
  return projectPage(site.ordered, all, site.awards, slug)
}

export function previewImages(files: Record<string, string>, page: PreviewPage): Image[] {
  const covers = previewList(files).map((project) => project.cover)
  if (page.kind === 'projects') return covers
  return [...covers, ...(previewProject(files, page.slug)?.project.images ?? [])]
}

export function previewSources(
  photos: Record<string, string>,
  fallback: (image: Image) => PhotoSources,
) {
  return (image: Image): PhotoSources => {
    const url = photos[photoFolder(image)]
    return url ? { avif: '', webp: `${url} 1600w`, fallback: url } : fallback(image)
  }
}
