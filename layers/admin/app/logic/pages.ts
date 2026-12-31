import type { Contact, Home, Image, Offices, Site, Text } from '../../../../shared/schema/content'
import { updateAward } from './awards'
import { readFile, writeFile, type Draft } from './draft'
import { addPhotos, slugFromName, updateProject } from './editing'
import { addNewsPhoto, updateNews } from './news'
import { replaceAt } from './lists'
import { blank, typed, type Side } from './text'

export interface PageFiles {
  'pages/home.json': Home
  'pages/contact.json': Contact
  'pages/site.json': Site
  'offices.json': Offices
}

export type PagePath = keyof PageFiles
export type Office = Offices[number]

export function readPage<P extends PagePath>(draft: Draft, path: P): PageFiles[P] | undefined {
  return (readFile(draft, path) as PageFiles[P] | null) ?? undefined
}

export function updatePage<P extends PagePath>(
  draft: Draft,
  path: P,
  change: (page: PageFiles[P]) => PageFiles[P],
): Draft {
  const page = readPage(draft, path)
  return page ? writeFile(draft, path, change(page)) : draft
}

export function addOffice(offices: Offices): Offices {
  const id = slugFromName(
    '',
    offices.map((office) => office.id),
    'office',
  )
  return [...offices, { id, name: blank(), address: blank(), map: 'amap', phone: '', email: '' }]
}

export type DesignerText = 'name' | 'role' | 'caption'
export type Position = NonNullable<Home['designer']['positions']>['cn'][number]

export function setDesigner(home: Home, field: DesignerText, side: Side, value: string): Home {
  const text = typed(home.designer[field], side, value)
  const { [field]: _old, ...rest } = home.designer
  const kept = field === 'name' || text.en.trim() || text.cn.trim()
  return { ...home, designer: { ...rest, ...(kept && { [field]: text }) } as Home['designer'] }
}

export const bioText = (home: Home): Text => ({
  en: home.designer.bio.en.join('\n'),
  cn: home.designer.bio.cn.join('\n'),
})

export function setBio(home: Home, side: Side, value: string): Home {
  const kept = value.split('\n').filter((line) => line.trim())
  const bio = { ...home.designer.bio, [side]: kept }
  return { ...home, designer: { ...home.designer, bio } }
}

export function setPositions(home: Home, change: (list: Position[]) => Position[]): Home {
  const positions = { cn: change(home.designer.positions?.cn ?? []) }
  return { ...home, designer: { ...home.designer, positions } }
}

export function linkSlide(home: Home, at: number, project: string | undefined): Home {
  const slide = home.slides[at]
  if (!slide) return home
  const next = { image: slide.image, ...(project && { project }) }
  return { ...home, slides: replaceAt(home.slides, at, next) }
}

export function addSlide(home: Home, image: Image, project?: string): Home {
  return { ...home, slides: [...home.slides, { image, ...(project && { project }) }] }
}

export function setCareers(page: Contact, field: 'email' | 'phone', value: string): Contact {
  const { [field]: _old, ...careers } = page.careers
  return { ...page, careers: value.trim() ? { ...careers, [field]: value } : careers }
}

type Attach = (draft: Draft, image: Image) => Draft

const TARGETS: Record<string, (rest: string) => Attach> = {
  news: (slug) => (draft, image) => updateNews(draft, slug, (item) => addNewsPhoto(item, image)),
  award: (id) => (draft, image) => updateAward(draft, id, (award) => ({ ...award, image })),
  slide: () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => addSlide(home, image)),
  'home-photo': () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => ({ ...home, photo: image })),
  designer: () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => ({
      ...home,
      designer: { ...home.designer, photo: image },
    })),
  office: (id) => (draft, image) =>
    readPage(draft, 'offices.json')?.some((office) => office.id === id)
      ? updatePage(draft, 'offices.json', (offices) =>
          offices.map((office) => (office.id === id ? { ...office, photo: image } : office)),
        )
      : draft,
  careers: () => (draft, image) =>
    updatePage(draft, 'pages/contact.json', (contact) => ({
      ...contact,
      careers: { ...contact.careers, photo: image },
    })),
}

const TARGET_FILES: Record<string, (rest: string) => string> = {
  news: (slug) => `news/${slug}.json`,
  award: () => 'awards.json',
  slide: () => 'pages/home.json',
  'home-photo': () => 'pages/home.json',
  designer: () => 'pages/home.json',
  office: () => 'offices.json',
  careers: () => 'pages/contact.json',
}

export function targetFile(target: string): string | undefined {
  const at = target.indexOf(':')
  if (at === -1) return `projects/${target}.json`
  return TARGET_FILES[target.slice(0, at)]?.(target.slice(at + 1))
}

export function attachPhoto(draft: Draft, target: string, image: Image): Draft | 'gone' {
  const [kind = '', rest] = target.split(':')
  const next =
    rest === undefined
      ? updateProject(draft, target, (item) => addPhotos(item, [image]))
      : TARGETS[kind]?.(rest)(draft, image)
  return !next || next === draft ? 'gone' : next
}

function swap(value: unknown, image: Image): unknown {
  if (Array.isArray(value)) return value.map((item) => swap(item, image))
  if (value === null || typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  if (record.id === image.id && typeof record.width === 'number') return image
  return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, swap(item, image)]))
}

const mentions = (value: unknown, id: string) => JSON.stringify(value).includes(`"id":"${id}"`)

export function editPhotoEverywhere(draft: Draft, image: Image): Draft {
  const paths = new Set([...Object.keys(draft.base.files), ...Object.keys(draft.edits)])
  let next = draft
  for (const path of paths) {
    const value = readFile(next, path)
    if (value !== null && mentions(value, image.id))
      next = writeFile(next, path, swap(value, image))
  }
  return next
}
