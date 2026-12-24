import type { z } from 'zod'
import * as schema from './content.ts'
import type { Image, Project, Text } from './content.ts'
import { LOCALES } from './locales.ts'
import { issueMessage, MESSAGES, type MessageKey } from './messages.ts'
import { RESERVED_SLUGS } from './reservedSlugs.ts'

export interface Problem {
  file: string
  field: string
  message: Text
}

export interface Report {
  errors: Problem[]
  warnings: Problem[]
}

export const SINGLE_FILES = [
  'categories.json',
  'offices.json',
  'order.json',
  'awards.json',
  'pages/home.json',
  'pages/contact.json',
  'pages/site.json',
] as const

const RANK = [...SINGLE_FILES.slice(0, 4), 'projects/', 'news/', ...SINGLE_FILES.slice(4)]

const rank = (file: string) => {
  const index = RANK.findIndex((prefix) => file.startsWith(prefix))
  return index === -1 ? RANK.length : index
}

const FOLDER = /^(projects|news)\/([^/]+)\.json$/

export const LIMITS = {
  files: 2000,
  bytes: 20_000_000,
  fileBytes: 256_000,
  depth: 64,
  problems: 200,
}

const ALL = '*'

const encoder = new TextEncoder()
export const byteLength = (text: string) => encoder.encode(text).length

type Path = readonly PropertyKey[]

const field = (path: Path) => path.map(String).join('.')

const ECHO = 200

const cut = (value: string) => (value.length > ECHO ? `${value.slice(0, ECHO - 1)}…` : value)

function add(list: Problem[], { file, field, message }: Problem) {
  if (list.length < LIMITS.problems) list.push({ file: cut(file), field: cut(field), message })
  else if (list.length === LIMITS.problems) {
    list.push({ file: ALL, field: '', message: MESSAGES['too-many-errors'] })
  }
}

class Collector {
  readonly errors: Problem[] = []
  readonly warnings: Problem[] = []

  error(file: string, path: Path, key: MessageKey) {
    add(this.errors, { file, field: field(path), message: MESSAGES[key] })
  }

  warn(file: string, path: Path, key: MessageKey) {
    add(this.warnings, { file, field: field(path), message: MESSAGES[key] })
  }

  issues(file: string, issues: readonly z.core.$ZodIssue[]) {
    for (const issue of issues) {
      const keys = issue.code === 'unrecognized_keys' ? issue.keys : [undefined]
      for (const key of keys) {
        if (this.errors.length > LIMITS.problems) return
        const path = key === undefined ? issue.path : [...issue.path, key]
        add(this.errors, { file, field: field(path), message: issueMessage(issue) })
      }
    }
  }

  report(): Report {
    const byFile = (a: Problem, b: Problem) =>
      rank(a.file) - rank(b.file) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
    return { errors: this.errors.sort(byFile), warnings: this.warnings.sort(byFile) }
  }
}

type Shape = { kind: 'ok' } | { kind: 'too-deep' } | { kind: 'unsafe'; paths: Path[] }

function inspect(json: unknown): Shape {
  const paths: Path[] = []
  const stack: [unknown, Path][] = [[json, []]]
  for (let next = stack.pop(); next; next = stack.pop()) {
    const [value, path] = next
    if (typeof value !== 'object' || value === null) continue
    if (path.length >= LIMITS.depth) return { kind: 'too-deep' }
    for (const [key, child] of Object.entries(value)) {
      if (key === '__proto__') paths.push([...path, key])
      else stack.push([child, [...path, key]])
    }
  }
  return paths.length > 0 ? { kind: 'unsafe', paths } : { kind: 'ok' }
}

function read<T>(out: Collector, file: string, text: string, rules: z.ZodType<T>): T | undefined {
  if (byteLength(text) > LIMITS.fileBytes) {
    out.error(file, [], 'too-large')
    return undefined
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    out.error(file, [], 'invalid-json')
    return undefined
  }
  const shape = inspect(json)
  if (shape.kind === 'too-deep') {
    out.error(file, [], 'too-deep')
    return undefined
  }
  if (shape.kind === 'unsafe') {
    for (const path of shape.paths) out.error(file, path, 'unknown-field')
    return undefined
  }
  const result = rules.safeParse(json, { reportInput: true })
  if (!result.success) {
    out.issues(file, result.error.issues)
    return undefined
  }
  return result.data
}

function duplicates(out: Collector, file: string, prefix: Path, items: readonly { id: string }[]) {
  const seen = new Set<string>()
  items.forEach(({ id }, index) => {
    if (seen.has(id)) out.error(file, [...prefix, index, 'id'], 'duplicate')
    seen.add(id)
  })
}

interface Entry<T> {
  file: string
  name: string
  data: T | undefined
}

function isTextField(record: unknown, path: string) {
  const parts = path.split('.')
  let node = record
  for (const part of parts) {
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, part)) return false
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' && ['en', 'cn'].includes(parts.at(-1) ?? '')
}

function readFolder<T extends { slug: string; machineTranslated: string[] }>(
  out: Collector,
  entries: [string, string, string][],
  rules: z.ZodType<T>,
  taken: readonly string[],
): Entry<T>[] {
  const seen = new Set<string>()
  return entries.map(([file, name, text]) => {
    const data = read(out, file, text, rules)
    if (data) {
      if (data.slug !== name) out.error(file, ['slug'], 'slug-file')
      if (seen.has(data.slug)) out.error(file, ['slug'], 'duplicate')
      if (taken.includes(data.slug)) out.error(file, ['slug'], 'old-address')
      seen.add(data.slug)
      data.machineTranslated.forEach((path, index) => {
        if (!isTextField(data, path)) out.error(file, ['machineTranslated', index], 'text-field')
      })
    }
    return { file, name, data }
  })
}

function sameTitles(out: Collector, entries: Entry<{ title: Text; hidden: boolean }>[]) {
  const shown = entries.flatMap(({ file, data }) => (data && !data.hidden ? [{ file, data }] : []))
  for (const locale of LOCALES) {
    const byTitle = Map.groupBy(shown, ({ data }) => data.title[locale].replace(/\s+/g, ' ').trim())
    for (const same of byTitle.values()) {
      if (same.length < 2) continue
      for (const { file } of same) out.error(file, ['title', locale], 'duplicate-title')
    }
  }
}

export function validateContent(
  files: Readonly<Record<string, string>>,
  options: { photos: ReadonlySet<string> | 'skip' },
): Report {
  const out = new Collector()
  const entries = Object.entries(files)
  const bytes = entries.reduce((sum, [file, text]) => sum + byteLength(file) + byteLength(text), 0)
  if (entries.length > LIMITS.files || bytes > LIMITS.bytes) {
    out.error(ALL, [], 'too-many-files')
    return out.report()
  }
  const texts = new Map<string, string>()
  const folders = {
    projects: [] as [string, string, string][],
    news: [] as [string, string, string][],
  }

  for (const [file, text] of entries.sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [, folder, name] = FOLDER.exec(file) ?? []
    if (name) folders[folder as 'projects' | 'news'].push([file, name, text])
    else if ((SINGLE_FILES as readonly string[]).includes(file)) texts.set(file, text)
    else out.error(file, [], 'unknown-file')
  }

  const single = <T>(file: (typeof SINGLE_FILES)[number], rules: z.ZodType<T>) => {
    const text = texts.get(file)
    if (text === undefined) {
      out.error(file, [], 'missing-file')
      return undefined
    }
    return read(out, file, text, rules)
  }

  const categories = single('categories.json', schema.categories)
  const offices = single('offices.json', schema.offices)
  const order = single('order.json', schema.order)
  const awards = single('awards.json', schema.awards)
  const home = single('pages/home.json', schema.home)
  const contact = single('pages/contact.json', schema.contact)
  single('pages/site.json', schema.site)
  const projects = readFolder(out, folders.projects, schema.project, RESERVED_SLUGS.projects)
  const news = readFolder(out, folders.news, schema.news, RESERVED_SLUGS.news)

  sameTitles(out, projects)
  sameTitles(out, news)

  const projectsByName = new Map(projects.map((entry) => [entry.name, entry.data]))

  const linkProject = (file: string, path: Path, name: string) => {
    if (!projectsByName.has(name)) out.error(file, path, 'unknown-project')
    else if (projectsByName.get(name)?.hidden) out.warn(file, path, 'hidden-project')
  }

  if (categories) duplicates(out, 'categories.json', [], categories)
  if (offices) duplicates(out, 'offices.json', [], offices)

  if (awards) {
    duplicates(out, 'awards.json', ['bodies'], awards.bodies)
    duplicates(out, 'awards.json', ['awards'], awards.awards)
    const bodies = new Set(awards.bodies.map(({ id }) => id))
    awards.awards.forEach((award, index) => {
      if (!bodies.has(award.body))
        out.error('awards.json', ['awards', index, 'body'], 'unknown-body')
      award.projects.forEach((name, link) => {
        linkProject('awards.json', ['awards', index, 'projects', link], name)
      })
    })
  }

  home?.slides.forEach(({ project }, index) => {
    if (project) linkProject('pages/home.json', ['slides', index, 'project'], project)
  })

  if (categories) {
    const ids = new Set(categories.map(({ id }) => id))
    for (const { file, data } of projects) {
      if (data && !ids.has(data.category)) out.error(file, ['category'], 'unknown-category')
    }
  }

  if (order) checkOrder(out, order, projectsByName)

  for (const { file, data } of projects) {
    if (!data) continue
    if (data.year === undefined) out.warn(file, ['year'], 'no-year')
    if (!data.description) out.warn(file, ['description'], 'no-description')
  }

  const known = options.photos
  if (known !== 'skip') {
    const photo = (file: string, path: Path, image: Image | undefined) => {
      if (image && !known.has(image.id)) out.error(file, path, 'unknown-photo')
    }
    offices?.forEach((office, i) => {
      photo('offices.json', [i, 'photo'], office.photo)
    })
    awards?.awards.forEach((award, i) => {
      photo('awards.json', ['awards', i, 'image'], award.image)
      photo('awards.json', ['awards', i, 'displayImage', 'en'], award.displayImage?.en)
      photo('awards.json', ['awards', i, 'displayImage', 'cn'], award.displayImage?.cn)
    })
    for (const { file, data } of projects) {
      if (!data) continue
      photo(file, ['cover'], data.cover)
      data.images.forEach((image, i) => {
        photo(file, ['images', i], image)
      })
    }
    for (const { file, data } of news) {
      if (!data) continue
      photo(file, ['cover'], data.cover)
      data.body.forEach((block, i) => {
        if (block.type === 'image') photo(file, ['body', i, 'image'], block.image)
      })
    }
    home?.slides.forEach((slide, i) => {
      photo('pages/home.json', ['slides', i, 'image'], slide.image)
    })
    photo('pages/home.json', ['designer', 'photo'], home?.designer.photo)
    photo('pages/contact.json', ['careers', 'photo'], contact?.careers.photo)
  }

  return out.report()
}

function checkOrder(
  out: Collector,
  order: schema.Order,
  projects: ReadonlyMap<string, Project | undefined>,
) {
  const listed = new Set<string>()
  for (const [key, names] of Object.entries(order)) {
    names.forEach((name, index) => {
      const path = [key, index]
      if (!projects.has(name)) out.error('order.json', path, 'unknown-project')
      else if (listed.has(name)) out.error('order.json', path, 'listed-twice')
      else {
        const project = projects.get(name)
        if (project && String(project.year ?? 'none') !== key) {
          out.error('order.json', path, 'wrong-year')
        }
      }
      listed.add(name)
    })
  }
  for (const name of projects.keys()) {
    if (!listed.has(name)) out.error('order.json', [name], 'missing-order')
  }
}
