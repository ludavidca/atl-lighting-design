import type { Contact, Home, Image, Offices, Site } from '../../../../shared/schema/content'
import { updateAward } from './awards'
import { readFile, writeFile, type Draft } from './draft'
import { addPhotos, slugFromName, updateProject } from './editing'
import { addNewsPhoto, updateNews } from './news'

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
  const blank = { en: '', cn: '' }
  return [...offices, { id, name: blank, address: blank, map: 'amap', phone: '', email: '' }]
}

type Attach = (draft: Draft, image: Image) => Draft

const TARGETS: Record<string, (rest: string) => Attach> = {
  news: (slug) => (draft, image) => updateNews(draft, slug, (item) => addNewsPhoto(item, image)),
  award: (id) => (draft, image) => updateAward(draft, id, (award) => ({ ...award, image })),
  slide: () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => ({
      ...home,
      slides: [...home.slides, { image }],
    })),
  'home-photo': () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => ({ ...home, photo: image })),
  designer: () => (draft, image) =>
    updatePage(draft, 'pages/home.json', (home) => ({
      ...home,
      designer: { ...home.designer, photo: image },
    })),
  office: (id) => (draft, image) =>
    updatePage(draft, 'offices.json', (offices) =>
      offices.map((office) => (office.id === id ? { ...office, photo: image } : office)),
    ),
  careers: () => (draft, image) =>
    updatePage(draft, 'pages/contact.json', (contact) => ({
      ...contact,
      careers: { ...contact.careers, photo: image },
    })),
}

export function attachPhoto(draft: Draft, target: string, image: Image): Draft {
  const at = target.indexOf(':')
  if (at === -1) return updateProject(draft, target, (item) => addPhotos(item, [image]))
  const attach = TARGETS[target.slice(0, at)]
  return attach ? attach(target.slice(at + 1))(draft, image) : draft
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
