import type { Image, Order, Project } from '../../../../shared/schema/content'
import { readFile, serialise, writeFile, type Draft } from './draft'

type Photo = Image
export type ProjectFile = Omit<Project, 'cover' | 'hidden' | 'machineTranslated'> & {
  cover?: Photo
  hidden?: boolean
  machineTranslated?: string[]
}
type AwardsFile = { awards: { projects?: string[] }[] }
type OrderFile = Order
type HomeFile = { slides: { project?: string }[] }

export interface YearGroup {
  year: number | null
  projects: ProjectFile[]
}

const NO_YEAR = 'none'
const PROJECTS = /^projects\/([^/]+)\.json$/
const NEW_PROJECT = 'new-project'

export const projectPath = (slug: string) => `projects/${slug}.json`
const yearKey = (year: number | null) => (year === null ? NO_YEAR : String(year))

export function listProjects(draft: Draft): ProjectFile[] {
  return [...Object.keys(draft.base.files), ...Object.keys(draft.edits)]
    .filter((path, index, all) => PROJECTS.test(path) && all.indexOf(path) === index)
    .map((path) => readFile(draft, path) as ProjectFile | null)
    .filter((project): project is ProjectFile => project !== null)
}

export function findProject(draft: Draft, slug: string): ProjectFile | undefined {
  return (readFile(draft, projectPath(slug)) as ProjectFile | null) ?? undefined
}

const readOrder = (draft: Draft) => readFile(draft, 'order.json') as OrderFile

export function yearGroups(projects: ProjectFile[], order: OrderFile): YearGroup[] {
  const years = [...new Set(projects.map((project) => project.year ?? null))].sort(
    (a, b) => (b ?? Infinity) - (a ?? Infinity),
  )
  return years.map((year) => {
    const ranked = order[yearKey(year)] ?? []
    return {
      year,
      projects: projects
        .filter((project) => (project.year ?? null) === year)
        .sort((a, b) => ranked.indexOf(a.slug) - ranked.indexOf(b.slug)),
    }
  })
}

export function groupsOf(draft: Draft): YearGroup[] {
  return yearGroups(listProjects(draft), readOrder(draft))
}

export function updateProject(
  draft: Draft,
  slug: string,
  change: (project: ProjectFile) => ProjectFile,
): Draft {
  const project = findProject(draft, slug)
  return project ? writeFile(draft, projectPath(slug), change(project)) : draft
}

function withoutSlug(order: OrderFile, slug: string): OrderFile {
  return Object.fromEntries(
    Object.entries(order)
      .map(([key, slugs]) => [key, slugs.filter((item) => item !== slug)] as const)
      .filter(([, slugs]) => slugs.length > 0),
  )
}

export function moveProject(draft: Draft, slug: string, year: number | null, index: number): Draft {
  const moved = updateProject(draft, slug, ({ year: _old, ...project }) =>
    year === null ? project : { ...project, year },
  )
  const order = withoutSlug(readOrder(draft), slug)
  const peers = [...(order[yearKey(year)] ?? [])]
  peers.splice(index, 0, slug)
  return writeFile(moved, 'order.json', { ...order, [yearKey(year)]: peers })
}

export function slugFromName(
  name: string,
  taken: readonly string[],
  fallback = NEW_PROJECT,
): string {
  const base =
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)
      .replace(/-+$/, '') || fallback
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${String(n)}`
  return slug
}

export function addProject(draft: Draft, category: string): { draft: Draft; slug: string } {
  const slug = slugFromName(
    '',
    listProjects(draft).map((project) => project.slug),
  )
  const blank = { en: '', cn: '' }
  const project = { slug, category, title: blank, location: blank, images: [] }
  const added = writeFile(draft, projectPath(slug), project)
  return { draft: moveProject(added, slug, null, 0), slug }
}

export const isPublished = (draft: Draft, slug: string) =>
  draft.base.files[projectPath(slug)] !== undefined

function forget(draft: Draft, path: string): Draft {
  if (draft.base.files[path] !== undefined) return writeFile(draft, path, null)
  const { [path]: _gone, ...edits } = draft.edits
  return { ...draft, edits }
}

export function renameProject(
  draft: Draft,
  from: string,
  name: string,
): { draft: Draft; slug: string } {
  const project = findProject(draft, from)
  if (!project || isPublished(draft, from)) return { draft, slug: from }
  const others = listProjects(draft)
    .map((item) => item.slug)
    .filter((slug) => slug !== from)
  const slug = slugFromName(name, others)
  const order = Object.fromEntries(
    Object.entries(readOrder(draft)).map(([key, slugs]) => [
      key,
      slugs.map((item) => (item === from ? slug : item)),
    ]),
  )
  const renamed = writeFile(forget(draft, projectPath(from)), projectPath(slug), {
    ...project,
    slug,
  })
  return { draft: writeFile(renamed, 'order.json', order), slug }
}

export function deleteProject(draft: Draft, slug: string): Draft {
  let next = writeFile(
    forget(draft, projectPath(slug)),
    'order.json',
    withoutSlug(readOrder(draft), slug),
  )
  const awards = readFile(next, 'awards.json') as AwardsFile | null
  if (awards?.awards.some((award) => award.projects?.includes(slug))) {
    next = writeFile(next, 'awards.json', {
      ...awards,
      awards: awards.awards.map((award) =>
        award.projects?.includes(slug)
          ? { ...award, projects: award.projects.filter((item) => item !== slug) }
          : award,
      ),
    })
  }
  const home = readFile(next, 'pages/home.json') as HomeFile | null
  if (home?.slides.some((slide) => slide.project === slug)) {
    next = writeFile(next, 'pages/home.json', {
      ...home,
      slides: home.slides.map(({ project, ...slide }) =>
        project === slug ? slide : { ...slide, project },
      ),
    })
  }
  return next
}

export function setText(
  project: ProjectFile,
  field: 'title' | 'location' | 'description',
  lang: 'en' | 'cn',
  value: string,
): ProjectFile {
  const marked = (project.machineTranslated ?? []).filter((path) => path !== `${field}.${lang}`)
  const text = { en: '', cn: '', ...project[field], [lang]: value }
  const { [field]: _old, machineTranslated: _marks, ...rest } = project
  const kept =
    field === 'description' && !text.en.trim() && !text.cn.trim() ? {} : { [field]: text }
  const marks = project.machineTranslated === undefined ? {} : { machineTranslated: marked }
  return { ...rest, ...kept, ...marks } as ProjectFile
}

export function confirmTranslation(project: ProjectFile, path: string): ProjectFile {
  return {
    ...project,
    machineTranslated: (project.machineTranslated ?? []).filter((item) => item !== path),
  }
}

export function addPhotos(project: ProjectFile, photos: Photo[]): ProjectFile {
  const known = new Set(project.images.map((image) => image.id))
  const fresh = photos.filter((photo) => !known.has(photo.id) && known.add(photo.id))
  const images = [...project.images, ...fresh]
  return { ...project, images, cover: project.cover ?? images[0] }
}

export function movePhoto(project: ProjectFile, from: number, to: number): ProjectFile {
  const images = [...project.images]
  images.splice(to, 0, ...images.splice(from, 1))
  return { ...project, images }
}

export function setCover(project: ProjectFile, id: string): ProjectFile {
  const cover = project.images.find((image) => image.id === id)
  return cover ? { ...project, cover } : project
}

export function removePhoto(project: ProjectFile, id: string): ProjectFile {
  const images = project.images.filter((image) => image.id !== id)
  const { cover: old, ...rest } = project
  const cover = old?.id === id ? images[0] : old
  return cover ? { ...rest, images, cover } : { ...rest, images }
}

export function editPhoto(project: ProjectFile, photo: Photo): ProjectFile {
  const swap = (image: Photo) => (image.id === photo.id ? photo : image)
  const cover = project.cover && swap(project.cover)
  return { ...project, images: project.images.map(swap), ...(cover && { cover }) }
}

export function projectState(draft: Draft, slug: string): 'new' | 'changed' | 'live' {
  const base = draft.base.files[projectPath(slug)]
  if (!base) return 'new'
  return serialise(JSON.parse(base.text)) === serialise(findProject(draft, slug))
    ? 'live'
    : 'changed'
}

export function missingLanguage(project: ProjectFile): 'en' | 'cn' | undefined {
  const blank = (lang: 'en' | 'cn') => !project.title[lang].trim() || !project.location[lang].trim()
  if (blank('en')) return 'en'
  return blank('cn') ? 'cn' : undefined
}

export function findProjects(
  projects: ProjectFile[],
  category: string | null,
  query: string,
): ProjectFile[] {
  const words = query.trim().toLowerCase()
  return projects.filter(
    (project) =>
      (!category || project.category === category) &&
      (!words ||
        [project.title.en, project.title.cn, project.location.en, project.location.cn]
          .join(' ')
          .toLowerCase()
          .includes(words)),
  )
}
